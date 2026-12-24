package com.workflow.device.data.repository

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import com.workflow.device.data.local.db.AppDatabase
import com.workflow.device.data.local.db.ScreensaverEntity
import com.workflow.device.data.log.AppLog
import com.workflow.device.data.remote.ApiFactory
import com.workflow.device.data.remote.dto.Envelope
import com.workflow.device.data.remote.dto.ScreensaverDto
import com.workflow.device.data.remote.dto.ScreensaverListDto
import com.workflow.device.data.remote.dto.SocketRemovalDto
import com.workflow.device.data.remote.dto.SocketScreensaverEventDto
import com.workflow.device.data.screensaver.ScreensaverFiles
import com.workflow.device.data.screensaver.ScreensaverItem
import com.workflow.device.data.screensaver.ScreensaverPlan
import com.workflow.device.data.screensaver.StoredScreensaver
import com.workflow.device.domain.screensaver.ScreensaverSource
import java.io.IOException
import java.time.Clock
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class ScreensaverRepository @Inject constructor(
    private val database: AppDatabase,
    private val devices: DeviceRepository,
    private val apis: ApiFactory,
    private val json: Json,
    private val files: ScreensaverFiles,
    private val clock: Clock,
) : ScreensaverSource {
    private val screensavers get() = database.screensaverDao()
    private val syncLock = Mutex()
    private val lock = Mutex()
    private val revision = AtomicLong()
    private val generations = ConcurrentHashMap<String, Long>()
    private val downloading = ConcurrentHashMap.newKeySet<String>()

    override val videos: Flow<List<String>> = screensavers.observeAll().map { rows ->
        rows.filter { files.exists(it.data) }.map { files.file(it.data).path }
    }

    suspend fun syncUntilDone() {
        while (true) {
            when (sync()) {
                SyncResult.DONE, SyncResult.UNPAIRED -> return
                SyncResult.STALE -> {
                    AppLog.info("Screensavers: list changed during sync, retrying in $STALE_RETRY_MS ms")
                    delay(STALE_RETRY_MS)
                }
                SyncResult.FAILED -> {
                    AppLog.warn("Screensavers: sync failed, retrying in $FAILURE_RETRY_MS ms")
                    delay(FAILURE_RETRY_MS)
                }
            }
        }
    }

    suspend fun sync(): SyncResult = syncLock.withLock {
        withContext(Dispatchers.IO) {
            val device = devices.device() ?: return@withContext SyncResult.UNPAIRED
            AppLog.info("Screensavers: sync started")
            val started = revision.get()
            val items = fetch(device.api, device.id) ?: return@withContext SyncResult.FAILED
            val plan = lock.withLock {
                if (started != revision.get()) return@withContext SyncResult.STALE
                if (devices.device()?.id != device.id) return@withContext SyncResult.UNPAIRED
                val stored = screensavers.getAll().map {
                    StoredScreensaver(it.id, it.name, it.data, files.exists(it.data))
                }
                val plan = ScreensaverPlan.of(stored, items)
                AppLog.info(
                    "Screensavers: ${stored.size} stored, ${items.size} on server; download ${plan.downloads.map { it.name }}, " +
                        "rename ${plan.updates.map { it.name }}, remove ${plan.removals.map { it.name }}",
                )
                val now = clock.millis()
                if (plan.removals.isNotEmpty()) screensavers.delete(plan.removals.map { it.id })
                plan.removals.forEach { files.delete(it.data) }
                plan.updates.forEach { screensavers.rename(it.id, it.name, now) }
                plan
            }
            val generation = plan.downloads.associate { it.id to generationOf(it.id) }
            var failed = false
            plan.downloads.forEach { item ->
                if (!download(device.id, device.api, item, generation.getValue(item.id))) failed = true
            }
            cleanUp()
            AppLog.info(
                "Screensavers synced: ${items.size} total, ${plan.downloads.size} downloaded, " +
                    "${plan.updates.size} changed, ${plan.removals.size} removed",
            )
            if (failed) SyncResult.FAILED else SyncResult.DONE
        }
    }

    suspend fun applyUpsertEvent(payload: String) = withContext(Dispatchers.IO) {
        revision.incrementAndGet()
        val device = devices.device() ?: return@withContext
        val event = runCatching { json.decodeFromString(SocketScreensaverEventDto.serializer(), payload) }
            .onFailure { AppLog.warn("Screensaver event could not be read", it) }
            .getOrNull() ?: return@withContext
        val item = event.screensaver.toItem()
        AppLog.info("Screensavers: upsert event for \"${item.name}\" (${item.id})")
        if (!ScreensaverPlan.FILE.matches(item.data)) {
            AppLog.warn("Screensaver event has an invalid file name")
            return@withContext
        }
        val generation = nextGeneration(item.id)
        val renamed = lock.withLock {
            val old = screensavers.get(item.id) ?: return@withLock false
            if (old.data != item.data || !files.exists(old.data)) return@withLock false
            if (old.name != item.name) {
                AppLog.info("Screensavers: renamed \"${old.name}\" to \"${item.name}\"")
                screensavers.rename(item.id, item.name, clock.millis())
            }
            true
        }
        if (!renamed) download(device.id, device.api, item, generation)
    }

    suspend fun applyRemovalEvent(payload: String) = withContext(Dispatchers.IO) {
        revision.incrementAndGet()
        val event = runCatching { json.decodeFromString(SocketRemovalDto.serializer(), payload) }
            .onFailure { AppLog.warn("Screensaver removal could not be read", it) }
            .getOrNull() ?: return@withContext
        nextGeneration(event.id)
        lock.withLock {
            val old = screensavers.get(event.id) ?: return@withLock AppLog.info("Screensavers: removal event for unknown ${event.id}")
            AppLog.info("Screensavers: removed \"${old.name}\" (${old.id})")
            screensavers.delete(listOf(old.id))
            files.delete(old.data)
        }
    }

    private suspend fun fetch(api: String, deviceId: String): List<ScreensaverItem>? {
        val response = try {
            apis.device(api).screensavers(deviceId)
        } catch (error: CancellationException) {
            throw error
        } catch (error: IOException) {
            AppLog.warn("Screensaver list could not be loaded", error)
            return null
        }
        if (!response.isSuccessful) {
            AppLog.warn("Screensaver list returned ${response.code()}")
            return null
        }
        return runCatching {
            json.decodeFromString(
                Envelope.serializer(ScreensaverListDto.serializer()),
                response.body()?.string().orEmpty(),
            ).data?.screensavers?.map { it.toItem() }
        }.onFailure { AppLog.warn("Screensaver list could not be read", it) }.getOrNull()
    }

    private suspend fun download(
        deviceId: String,
        api: String,
        item: ScreensaverItem,
        generation: Long,
    ): Boolean {
        downloading += item.data
        try {
            if (files.exists(item.data)) {
                AppLog.info("Screensavers: \"${item.name}\" already on the device")
            } else {
                AppLog.info("Screensavers: downloading \"${item.name}\" (${item.data})")
                val started = clock.millis()
                val response = try {
                    apis.device(api).screensaver(deviceId, item.data)
                } catch (error: CancellationException) {
                    throw error
                } catch (error: IOException) {
                    AppLog.warn("Screensaver could not be downloaded", error)
                    return false
                }
                if (response.code() == NOT_FOUND) {
                    AppLog.warn("Screensavers: \"${item.name}\" is no longer on the server")
                    response.errorBody()?.close()
                    return true
                }
                if (!response.isSuccessful) {
                    AppLog.warn("Screensaver download returned ${response.code()}")
                    response.errorBody()?.close()
                    return false
                }
                try {
                    response.body()?.byteStream()?.use { files.write(item.data, it) } ?: return false
                    AppLog.info(
                        "Screensavers: saved \"${item.name}\", ${files.file(item.data).length() / 1024} KB in ${clock.millis() - started} ms",
                    )
                } catch (error: CancellationException) {
                    throw error
                } catch (error: IOException) {
                    AppLog.warn("Screensaver could not be saved", error)
                    return false
                }
            }
            commit(deviceId, item, generation)
            return true
        } finally {
            downloading -= item.data
        }
    }

    private suspend fun commit(deviceId: String, item: ScreensaverItem, generation: Long) = lock.withLock {
        val current = generations[item.id] == generation && devices.device()?.id == deviceId
        if (!current) {
            AppLog.info("Screensavers: \"${item.name}\" was replaced while downloading, discarding")
            if (screensavers.getAll().none { it.data == item.data }) files.delete(item.data)
            return@withLock
        }
        val old = screensavers.get(item.id)
        val now = clock.millis()
        screensavers.upsert(
            ScreensaverEntity(
                id = item.id,
                name = item.name,
                data = item.data,
                createdAt = old?.createdAt ?: now,
                updatedAt = now,
            ),
        )
        if (old != null && old.data != item.data) files.delete(old.data)
    }

    private suspend fun cleanUp() = lock.withLock {
        files.deleteExcept(screensavers.getAll().map { it.data }.toSet() + downloading)
    }

    private fun generationOf(id: String): Long = generations.getOrPut(id) { counter.incrementAndGet() }

    private fun nextGeneration(id: String): Long = counter.incrementAndGet().also { generations[id] = it }

    private fun ScreensaverDto.toItem() = ScreensaverItem(id, name, data)

    enum class SyncResult { DONE, STALE, FAILED, UNPAIRED }

    private companion object {
        val counter = AtomicLong()
        const val NOT_FOUND = 404
        const val STALE_RETRY_MS = 1_000L
        const val FAILURE_RETRY_MS = 30_000L
    }
}
