package workflow.attendance.data.repository

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import workflow.attendance.data.local.db.EmployeeDao
import workflow.attendance.data.local.db.EmployeeEntity
import workflow.attendance.data.log.AppLog
import workflow.attendance.data.remote.ApiFactory
import workflow.attendance.data.remote.dto.Envelope
import workflow.attendance.data.remote.dto.EmployeePageDto
import workflow.attendance.data.remote.dto.SocketEmployeeEventDto
import workflow.attendance.data.remote.dto.SocketRemovalDto
import java.io.IOException
import java.time.Clock
import java.util.concurrent.atomic.AtomicLong
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class EmployeeRepository @Inject constructor(
    private val dao: EmployeeDao,
    private val devices: DeviceRepository,
    private val apis: ApiFactory,
    private val json: Json,
    private val faces: FaceRepository,
    private val clock: Clock,
) {
    private val processedPhotos = java.util.concurrent.ConcurrentHashMap<String, String>()
    private val restored = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()
    private val directoryRevision = AtomicLong()
    private val syncLock = Mutex()

    fun observeAll() = dao.observeAll()

    suspend fun syncUntilDone() {
        while (true) {
            when (sync()) {
                SyncResult.DONE, SyncResult.UNPAIRED -> return
                SyncResult.STALE -> delay(STALE_RETRY_MS)
                SyncResult.FAILED -> delay(FAILURE_RETRY_MS)
            }
        }
    }

    suspend fun sync(): SyncResult = syncLock.withLock {
        withContext(Dispatchers.IO) {
            val device = devices.device() ?: return@withContext SyncResult.UNPAIRED
            val revision = directoryRevision.get()
            val all = try {
                fetchAll(device.api, device.id)
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                AppLog.warn("Employee sync failed", error)
                return@withContext SyncResult.FAILED
            } ?: return@withContext SyncResult.FAILED
            if (revision != directoryRevision.get()) return@withContext SyncResult.STALE
            if (devices.device()?.id != device.id) return@withContext SyncResult.UNPAIRED
            val plan = dao.reconcile(all, clock.millis())
            AppLog.info("Employees synced: ${all.size} total, ${plan.upserts.size} changed, ${plan.removedIds.size} removed")
            plan.removedIds.forEach { faces.deleteEmployee(it) }
            refreshGallery(device.id, dao.getAll(), plan.photoChangedIds.toSet())
            SyncResult.DONE
        }
    }

    private suspend fun fetchAll(api: String, deviceId: String): List<EmployeeEntity>? {
        val service = apis.device(api)
        val rows = mutableListOf<EmployeeEntity>()
        var page = 1
        while (true) {
            val response = try {
                service.employees(deviceId, page)
            } catch (error: IOException) {
                AppLog.warn("Employee page $page could not be loaded", error)
                return null
            }
            if (!response.isSuccessful) {
                AppLog.warn("Employee page $page returned ${response.code()}")
                return null
            }
            val body = json.decodeFromString(
                Envelope.serializer(EmployeePageDto.serializer()),
                response.body()?.string().orEmpty(),
            )
            val data = body.data ?: return null
            data.employees.mapTo(rows) { EmployeeMapper.fromServer(it, api, deviceId) }
            if (!data.pagination.hasNext) return rows
            page++
        }
    }

    suspend fun applyUpsertEvent(payload: String) = withContext(Dispatchers.IO) {
        directoryRevision.incrementAndGet()
        val device = devices.device() ?: return@withContext
        val event = runCatching { json.decodeFromString(SocketEmployeeEventDto.serializer(), payload) }
            .onFailure { AppLog.warn("Employee event could not be read", it) }
            .getOrNull() ?: return@withContext
        val existing = dao.get(event.employee.id)
        val row = dao.put(EmployeeMapper.fromSocket(event.employee, existing, device.api), clock.millis())
        val changed = existing == null || existing.photoUrl != row.photoUrl || existing.isDeleted
        refreshGallery(device.id, listOf(row), if (changed) setOf(row.id) else emptySet())
    }

    suspend fun applyRemovalEvent(payload: String) = withContext(Dispatchers.IO) {
        directoryRevision.incrementAndGet()
        val event = runCatching { json.decodeFromString(SocketRemovalDto.serializer(), payload) }
            .onFailure { AppLog.warn("Employee removal could not be read", it) }
            .getOrNull() ?: return@withContext
        val existing = dao.get(event.id) ?: return@withContext
        dao.put(existing.copy(isDeleted = true), clock.millis())
        processedPhotos.remove(event.id)
        faces.deleteEmployee(event.id)
    }

    private suspend fun refreshGallery(deviceId: String, rows: List<EmployeeEntity>, photoChanged: Set<String>) {
        rows.forEach { row ->
            if (devices.device()?.id != deviceId) return
            try {
                if (row.isDeleted) {
                    processedPhotos.remove(row.id)
                    faces.deleteEmployee(row.id)
                    return@forEach
                }
                if (row.id in photoChanged) processedPhotos.remove(row.id)
                if (row.id in photoChanged || !faces.hasServerPhoto(row.id)) refreshPhoto(row)
                if (restored.add(row.id)) faces.restoreCaptures(row.id)
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                AppLog.warn("Gallery update failed for an employee", error)
            }
        }
    }

    private suspend fun refreshPhoto(row: EmployeeEntity) {
        if (row.photoUrl.isEmpty()) {
            faces.removeServerPhoto(row.id)
            processedPhotos[row.id] = row.photoUrl
            return
        }
        if (processedPhotos[row.id] == row.photoUrl) return
        val device = devices.device() ?: return
        val response = try {
            apis.device(device.api).photo(row.photoUrl)
        } catch (error: IOException) {
            AppLog.warn("Employee photo could not be downloaded", error)
            return
        }
        when {
            response.isSuccessful -> {
                val bytes = response.body()?.bytes() ?: return
                faces.setServerPhoto(row.id, bytes)
                processedPhotos[row.id] = row.photoUrl
            }
            response.code() == 404 -> {
                faces.removeServerPhoto(row.id)
                processedPhotos[row.id] = row.photoUrl
            }
            else -> AppLog.warn("Employee photo returned ${response.code()}")
        }
    }

    enum class SyncResult { DONE, STALE, FAILED, UNPAIRED }

    private companion object {
        const val STALE_RETRY_MS = 1_000L
        const val FAILURE_RETRY_MS = 3_000L
    }
}
