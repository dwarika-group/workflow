package com.workflow.device.data.repository

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import com.workflow.device.data.local.db.AppDatabase
import com.workflow.device.data.local.db.QueueEntity
import com.workflow.device.data.log.AppLog
import com.workflow.device.data.remote.ApiFactory
import com.workflow.device.data.remote.dto.PunchDto
import com.workflow.device.domain.attendance.PunchLedger
import com.workflow.device.domain.attendance.PunchStatus
import com.workflow.device.domain.attendance.PunchTimestampFormatter
import com.workflow.device.domain.attendance.RecordedPunch
import com.workflow.device.domain.queue.QueueBackoffPolicy
import com.workflow.device.domain.queue.SendOutcome
import java.io.IOException
import java.time.Clock
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class PunchRepository @Inject constructor(
    private val database: AppDatabase,
    private val devices: DeviceRepository,
    private val apis: ApiFactory,
    private val clock: Clock,
) : PunchLedger {
    private val queue get() = database.punchQueueDao()

    fun observeQueued() = queue.observePending()

    override suspend fun lastPunchAt(employeeId: String): Instant? =
        queue.lastCreatedAt(employeeId)?.let(Instant::ofEpochMilli)

    override suspend fun lastStatus(employeeId: String, from: Instant, until: Instant): PunchStatus? =
        queue.lastStatus(employeeId, from.toEpochMilli(), until.toEpochMilli())?.let { runCatching { PunchStatus.valueOf(it) }.getOrNull() }

    override suspend fun record(punch: RecordedPunch) {
        val at = punch.punchedAt.toEpochMilli()
        queue.insert(
            QueueEntity(
                employeeId = punch.employeeId,
                status = punch.status.name,
                checkedAt = punch.checkedAt.toEpochMilli(),
                createdAt = at,
                updatedAt = at,
            ),
        )
        AppLog.info("Queue: added ${punch.status} for ${punch.employeeId} at ${punch.checkedAt}, ${queue.pending(Int.MAX_VALUE).size} waiting")
    }

    suspend fun sendNextBatch(): SendOutcome = withContext(Dispatchers.IO) {
        val device = devices.device() ?: return@withContext SendOutcome.EMPTY
        val batch = queue.pending(QueueBackoffPolicy.BATCH_SIZE)
        if (batch.isEmpty()) return@withContext SendOutcome.EMPTY
        AppLog.info("Queue: sending ${batch.size} punches (ids ${batch.map { it.id }})")
        val zone = devices.zoneId()
        val body = batch.map { PunchDto(it.employeeId, it.status, PunchTimestampFormatter.format(Instant.ofEpochMilli(it.checkedAt), zone)) }
        val response = try {
            apis.device(device.api).createRecords(device.id, body)
        } catch (error: CancellationException) {
            throw error
        } catch (error: IOException) {
            AppLog.warn("Punch batch could not be sent", error)
            return@withContext SendOutcome.RETRY
        }
        when {
            response.isSuccessful -> {
                queue.markExecuted(batch.map { it.id }, clock.millis())
                AppLog.info("Queue: sent ${batch.size} punches, server ${response.code()}")
                SendOutcome.SENT
            }
            response.code() == 422 -> {
                queue.markExecuted(batch.map { it.id }, clock.millis())
                AppLog.warn("Dropped ${batch.size} punches the server called malformed")
                SendOutcome.DROPPED
            }
            else -> {
                AppLog.warn("Queue: batch returned ${response.code()}, will retry")
                SendOutcome.RETRY
            }
        }
    }
}
