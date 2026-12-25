package com.workflow.device.domain.attendance

import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.temporal.ChronoUnit
import javax.inject.Inject

class RecordPunchUseCase @Inject constructor(
    private val ledger: PunchLedger,
    private val zone: DeviceZone,
    private val clock: Clock,
) {
    private val mutex = Mutex()

    suspend operator fun invoke(employeeId: String): PunchDecision = mutex.withLock {
        val now = clock.instant()
        val zoneId = zone.zoneId()
        val today = PunchTimestampFormatter.localDate(now, zoneId)
        if (isRepeatScan(ledger.lastPunchAt(employeeId), now)) return@withLock PunchDecision.AlreadyRecorded
        val lastToday = ledger.lastStatus(employeeId, today.atStartOfDay(zoneId).toInstant(), today.plusDays(1).atStartOfDay(zoneId).toInstant())
        val status = nextStatus(lastToday)
        val checkedAt = now.truncatedTo(ChronoUnit.SECONDS)
        ledger.record(RecordedPunch(employeeId, status, checkedAt, now))
        PunchDecision.Recorded(status, checkedAt, today, firstOfDay = lastToday == null)
    }

    companion object {
        val REPEAT_SCAN_WINDOW: Duration = Duration.ofMinutes(5)

        fun isRepeatScan(lastPunchAt: Instant?, now: Instant): Boolean {
            if (lastPunchAt == null) return false
            val elapsed = Duration.between(lastPunchAt, now)
            return !elapsed.isNegative && elapsed < REPEAT_SCAN_WINDOW
        }

        fun nextStatus(lastStatusToday: PunchStatus?): PunchStatus = lastStatusToday?.next() ?: PunchStatus.IN
    }
}
