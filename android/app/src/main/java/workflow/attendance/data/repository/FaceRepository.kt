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
import workflow.attendance.data.face.GalleryFiles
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
    private val files: GalleryFiles,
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
            if (!files.available()) {
                AppLog.warn("Learned photo skipped: all files access is off")
                return@withLock
            }
            val learned = faces.learned(employeeId)
            val evicted = GalleryPolicy.evictionsBeforeAdding(learned.map { LearnedPhoto(it.id, it.createdAt) })
            val evictedIds = evicted.mapTo(HashSet()) { it.id }
            var millis = at.toEpochMilli()
            while (files.capture(employeeId, millis).exists()) millis++
            val file = files.capture(employeeId, millis)
            files.write(file, face.crop.encode())
            faces.insert(
                FaceEntity(
                    employeeId = employeeId,
                    data = files.relative(file),
                    type = FaceEntity.TYPE_LOCAL,
                    embedding = EmbeddingCodec.encode(face.embedding),
                    createdAt = millis,
                    updatedAt = millis,
                ),
            )
            val removed = learned.filter { it.id in evictedIds }
            if (removed.isNotEmpty()) {
                faces.delete(removed.map { it.id })
                removed.forEach { files.delete(it.data) }
            }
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
            if (!files.available()) {
                AppLog.warn("Employee photo skipped: all files access is off")
                return@withLock false
            }
            val file = files.serverPhoto(employeeId)
            files.write(file, face.crop.encode())
            faces.deleteServer(employeeId)
            val now = clock.millis()
            faces.insert(
                FaceEntity(
                    employeeId = employeeId,
                    data = files.relative(file),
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
        lock.withLock {
            faces.deleteEmployee(employeeId)
            if (files.available()) files.deleteEmployee(employeeId)
        }
    }

    suspend fun restoreCaptures(employeeId: String) = withContext(Dispatchers.IO) {
        if (!files.available()) return@withContext
        lock.withLock {
            val known = faces.paths(employeeId).toHashSet()
            val onDisk = files.captures(employeeId).sortedBy { it.first }
            val keep = onDisk.takeLast(GalleryPolicy.MAX_LEARNED)
            onDisk.dropLast(GalleryPolicy.MAX_LEARNED).forEach { (_, file) ->
                if (files.relative(file) !in known) file.delete()
            }
            var restored = 0
            keep.forEach { (millis, file) ->
                val path = files.relative(file)
                if (path in known) return@forEach
                val embedding = runCatching { processor.fromCrop(file.readBytes()) }.getOrNull() ?: return@forEach
                faces.insert(
                    FaceEntity(
                        employeeId = employeeId,
                        data = path,
                        type = FaceEntity.TYPE_LOCAL,
                        embedding = EmbeddingCodec.encode(embedding),
                        createdAt = millis,
                        updatedAt = millis,
                    ),
                )
                restored++
            }
            if (restored > 0) AppLog.info("Restored $restored learned photos from storage")
        }
    }

    private suspend fun dropServerPhoto(employeeId: String) {
        faces.deleteServer(employeeId)
        database.employeeDao().setRecognisable(employeeId, false)
        if (files.available()) files.serverPhoto(employeeId).delete()
    }
}
