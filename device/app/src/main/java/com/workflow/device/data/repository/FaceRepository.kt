package com.workflow.device.data.repository

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import com.workflow.device.data.face.AvatarFiles
import com.workflow.device.data.face.EmbeddingCodec
import com.workflow.device.data.face.FacePhotoProcessor
import com.workflow.device.data.local.db.AppDatabase
import com.workflow.device.data.local.db.FaceEntity
import com.workflow.device.data.log.AppLog
import com.workflow.device.di.ApplicationScope
import com.workflow.device.domain.face.CapturedFace
import com.workflow.device.domain.face.AvatarSource
import com.workflow.device.domain.face.FaceGallery
import com.workflow.device.domain.face.FaceSetupStore
import com.workflow.device.domain.face.GalleryEntry
import com.workflow.device.domain.face.GalleryPolicy
import com.workflow.device.domain.face.LearnedPhoto
import java.time.Clock
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class FaceRepository @Inject constructor(
    private val database: AppDatabase,
    private val processor: FacePhotoProcessor,
    private val avatars: AvatarFiles,
    private val clock: Clock,
    @ApplicationScope scope: CoroutineScope,
) : FaceGallery, FaceSetupStore, AvatarSource {
    private val faces get() = database.faceDao()
    private val lock = Mutex()

    private val gallery = faces.observeGallery()
        .map { rows ->
            rows.groupBy { it.employeeId }.map { (employeeId, group) ->
                val setup = group.any { it.type == FaceEntity.TYPE_SETUP }
                val used = if (setup) group else group.filter { it.type == FaceEntity.TYPE_SERVER }
                GalleryEntry(
                    employeeId,
                    group.first().employeeName,
                    used.map { EmbeddingCodec.decode(it.embedding) },
                    group.first().birthDate,
                    group.first().gender,
                    group.first().designation,
                    setup,
                )
            }
        }
        .stateIn(scope, SharingStarted.Eagerly, null)

    override suspend fun entries(): List<GalleryEntry> = gallery.filterNotNull().first()

    override suspend fun addLearned(employeeId: String, face: CapturedFace, at: Instant) = withContext(Dispatchers.IO) {
        lock.withLock {
            val learned = faces.learned(employeeId)
            val evicted = GalleryPolicy.evictionsBeforeAdding(learned.map { LearnedPhoto(it.id, it.createdAt) })
            val millis = at.toEpochMilli()
            faces.insert(
                FaceEntity(
                    employeeId = employeeId,
                    type = FaceEntity.TYPE_LOCAL,
                    embedding = EmbeddingCodec.encode(face.embedding),
                    createdAt = millis,
                    updatedAt = millis,
                ),
            )
            if (evicted.isNotEmpty()) faces.delete(evicted.map { it.id })
            AppLog.info("Faces: learned a photo for $employeeId, ${learned.size + 1 - evicted.size} learned, ${evicted.size} oldest removed")
        }
    }

    override suspend fun saveSetup(employeeId: String, faces: List<CapturedFace>, at: Instant) = withContext(Dispatchers.IO) {
        val millis = at.toEpochMilli()
        lock.withLock {
            this@FaceRepository.faces.replaceSetup(
                employeeId,
                faces.map {
                    FaceEntity(
                        employeeId = employeeId,
                        type = FaceEntity.TYPE_SETUP,
                        embedding = EmbeddingCodec.encode(it.embedding),
                        createdAt = millis,
                        updatedAt = millis,
                    )
                },
            )
        }
        AppLog.info("Faces: saved ${faces.size} setup photos for $employeeId")
    }

    override fun avatar(employeeId: String): String? = avatars.file(employeeId)?.absolutePath

    suspend fun hasServerPhoto(employeeId: String): Boolean = faces.serverCount(employeeId) > 0

    suspend fun setServerPhoto(employeeId: String, photo: ByteArray): Boolean = withContext(Dispatchers.IO) {
        runCatching { avatars.save(employeeId, photo) }.onFailure { AppLog.warn("Avatar could not be saved for $employeeId", it) }
        val face = runCatching { processor.fromPhoto(photo) }
            .onFailure { AppLog.warn("Employee photo could not be processed", it) }
            .getOrNull()
        lock.withLock {
            if (face == null) {
                AppLog.warn("Faces: photo of $employeeId has no usable face, employee can't be recognised")
                dropServerPhoto(employeeId)
                return@withLock false
            }
            faces.deleteServer(employeeId)
            val now = clock.millis()
            faces.insert(
                FaceEntity(
                    employeeId = employeeId,
                    type = FaceEntity.TYPE_SERVER,
                    embedding = EmbeddingCodec.encode(face.embedding),
                    createdAt = now,
                    updatedAt = now,
                ),
            )
            database.employeeDao().setRecognisable(employeeId, true)
            AppLog.info("Faces: server photo set for $employeeId")
            true
        }
    }

    suspend fun removeServerPhoto(employeeId: String) = withContext(Dispatchers.IO) {
        AppLog.info("Faces: server photo removed for $employeeId")
        avatars.delete(employeeId)
        lock.withLock { dropServerPhoto(employeeId) }
    }

    suspend fun deleteEmployee(employeeId: String) = withContext(Dispatchers.IO) {
        AppLog.info("Faces: all photos deleted for $employeeId")
        avatars.delete(employeeId)
        lock.withLock { faces.deleteEmployee(employeeId) }
    }

    private suspend fun dropServerPhoto(employeeId: String) {
        faces.deleteServer(employeeId)
        database.employeeDao().setRecognisable(employeeId, false)
    }
}
