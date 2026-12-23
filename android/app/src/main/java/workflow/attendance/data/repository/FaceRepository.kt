package workflow.attendance.data.repository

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
import workflow.attendance.data.face.EmbeddingCodec
import workflow.attendance.data.face.FacePhotoProcessor
import workflow.attendance.data.local.db.AppDatabase
import workflow.attendance.data.local.db.FaceEntity
import workflow.attendance.data.log.AppLog
import workflow.attendance.di.ApplicationScope
import workflow.attendance.domain.face.CapturedFace
import workflow.attendance.domain.face.FaceGallery
import workflow.attendance.domain.face.GalleryEntry
import workflow.attendance.domain.face.GalleryPolicy
import workflow.attendance.domain.face.LearnedPhoto
import java.time.Clock
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class FaceRepository @Inject constructor(
    private val database: AppDatabase,
    private val processor: FacePhotoProcessor,
    private val clock: Clock,
    @ApplicationScope scope: CoroutineScope,
) : FaceGallery {
    private val faces get() = database.faceDao()
    private val lock = Mutex()

    private val gallery = faces.observeGallery()
        .map { rows ->
            rows.groupBy { it.employeeId }.map { (employeeId, group) ->
                GalleryEntry(
                    employeeId,
                    group.first().employeeName,
                    group.map { EmbeddingCodec.decode(it.embedding) },
                    group.first().birthDate,
                    group.first().gender,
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
        }
    }

    suspend fun hasServerPhoto(employeeId: String): Boolean = faces.serverCount(employeeId) > 0

    suspend fun setServerPhoto(employeeId: String, photo: ByteArray): Boolean = withContext(Dispatchers.IO) {
        val face = runCatching { processor.fromPhoto(photo) }
            .onFailure { AppLog.warn("Employee photo could not be processed", it) }
            .getOrNull()
        lock.withLock {
            if (face == null) {
                AppLog.warn("Employee photo has no usable face")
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
            true
        }
    }

    suspend fun removeServerPhoto(employeeId: String) = withContext(Dispatchers.IO) {
        lock.withLock { dropServerPhoto(employeeId) }
    }

    suspend fun deleteEmployee(employeeId: String) = withContext(Dispatchers.IO) {
        lock.withLock { faces.deleteEmployee(employeeId) }
    }

    private suspend fun dropServerPhoto(employeeId: String) {
        faces.deleteServer(employeeId)
        database.employeeDao().setRecognisable(employeeId, false)
    }
}
