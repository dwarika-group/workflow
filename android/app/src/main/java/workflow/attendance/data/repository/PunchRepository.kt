package workflow.attendance.data.repository

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import workflow.attendance.data.local.db.AppDatabase
import workflow.attendance.data.local.db.PunchQueueEntity
import workflow.attendance.data.log.AppLog
import workflow.attendance.data.remote.ApiFactory
import workflow.attendance.data.remote.dto.PunchDto
import workflow.attendance.domain.attendance.PunchLedger
import workflow.attendance.domain.attendance.PunchStatus
import workflow.attendance.domain.attendance.RecordedPunch
import workflow.attendance.domain.queue.QueueBackoffPolicy
import workflow.attendance.domain.queue.SendOutcome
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

    override suspend fun lastStatus(employeeId: String, date: String): PunchStatus? =
        queue.lastStatus(employeeId, date)?.let { runCatching { PunchStatus.valueOf(it) }.getOrNull() }

    override suspend fun record(punch: RecordedPunch) {
        val at = punch.punchedAt.toEpochMilli()
        queue.insert(
            PunchQueueEntity(
                employeeId = punch.employeeId,
                status = punch.status.name,
                checkedAt = punch.checkedAt,
                createdAt = at,
                updatedAt = at,
            ),
        )
    }

    suspend fun sendNextBatch(): SendOutcome = withContext(Dispatchers.IO) {
        val device = devices.device() ?: return@withContext SendOutcome.EMPTY
        val batch = queue.pending(QueueBackoffPolicy.BATCH_SIZE)
        if (batch.isEmpty()) return@withContext SendOutcome.EMPTY
        val body = batch.map { PunchDto(it.employeeId, it.status, it.checkedAt) }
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
                AppLog.info("Sent ${batch.size} punches")
                SendOutcome.SENT
            }
            response.code() == 422 -> {
                queue.markExecuted(batch.map { it.id }, clock.millis())
                AppLog.warn("Dropped ${batch.size} punches the server called malformed")
                SendOutcome.DROPPED
            }
            else -> {
                AppLog.warn("Punch batch returned ${response.code()}")
                SendOutcome.RETRY
            }
        }
    }
}
