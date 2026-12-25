package com.workflow.device.domain.attendance

import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

class RecordPunchUseCaseTest {
    private val kolkata = ZoneId.of("Asia/Kolkata")

    private class FakeLedger : PunchLedger {
        val punches = mutableListOf<RecordedPunch>()
        override suspend fun lastPunchAt(employeeId: String): Instant? =
            punches.filter { it.employeeId == employeeId }.maxOfOrNull { it.punchedAt }

        override suspend fun lastStatus(employeeId: String, from: Instant, until: Instant): PunchStatus? =
            punches.lastOrNull { it.employeeId == employeeId && it.checkedAt >= from && it.checkedAt < until }?.status

        override suspend fun record(punch: RecordedPunch) {
            punches += punch
        }
    }

    private class MutableClock(var now: Instant) : Clock() {
        override fun getZone(): ZoneId = ZoneOffset.UTC
        override fun withZone(zone: ZoneId?): Clock = this
        override fun instant(): Instant = now
    }

    private val ledger = FakeLedger()
    private val clock = MutableClock(Instant.parse("2026-12-22T03:30:00Z"))
    private val useCase = RecordPunchUseCase(ledger, object : DeviceZone {
        override suspend fun zoneId(): ZoneId = kolkata
    }, clock)

    private fun advance(duration: Duration) {
        clock.now = clock.now.plus(duration)
    }

    @Test
    fun firstPunchOfTheDateIsInThenAlternates() = runTest {
        val statuses = (1..4).map {
            val decision = useCase("emp-a") as PunchDecision.Recorded
            advance(Duration.ofMinutes(6))
            decision.status
        }
        assertEquals(listOf(PunchStatus.IN, PunchStatus.OUT, PunchStatus.IN, PunchStatus.OUT), statuses)
    }

    @Test
    fun onlyTheFirstScanOfTheDayIsFirstOfDay() = runTest {
        val first = useCase("emp-a") as PunchDecision.Recorded
        advance(Duration.ofMinutes(6))
        val second = useCase("emp-a") as PunchDecision.Recorded
        assertEquals(true, first.firstOfDay)
        assertEquals(false, second.firstOfDay)
        assertEquals(first.date, second.date)
    }

    @Test
    fun alternationResetsOnNewDateInDeviceZone() = runTest {
        clock.now = Instant.parse("2026-12-22T18:00:00Z")
        assertEquals(PunchStatus.IN, (useCase("emp-a") as PunchDecision.Recorded).status)
        clock.now = Instant.parse("2026-12-22T18:20:00Z")
        val second = useCase("emp-a") as PunchDecision.Recorded
        assertEquals(PunchStatus.OUT, second.status)
        clock.now = Instant.parse("2026-12-22T18:40:00Z")
        val nextDay = useCase("emp-a") as PunchDecision.Recorded
        assertEquals(PunchStatus.IN, nextDay.status)
        assertEquals("2026-12-23T00:10:00", PunchTimestampFormatter.format(nextDay.checkedAt, kolkata))
    }

    @Test
    fun eachEmployeeHasTheirOwnSequence() = runTest {
        assertEquals(PunchStatus.IN, (useCase("emp-a") as PunchDecision.Recorded).status)
        assertEquals(PunchStatus.IN, (useCase("emp-b") as PunchDecision.Recorded).status)
        advance(Duration.ofMinutes(6))
        assertEquals(PunchStatus.OUT, (useCase("emp-b") as PunchDecision.Recorded).status)
        assertEquals(PunchStatus.OUT, (useCase("emp-a") as PunchDecision.Recorded).status)
    }

    @Test
    fun repeatScanWithinFiveMinutesRecordsNothing() = runTest {
        useCase("emp-a")
        advance(Duration.ofMinutes(4).plusSeconds(59))
        assertEquals(PunchDecision.AlreadyRecorded, useCase("emp-a"))
        assertEquals(1, ledger.punches.size)
    }

    @Test
    fun scanAfterFiveMinutesAndOneSecondRecordsNextStatus() = runTest {
        useCase("emp-a")
        advance(Duration.ofMinutes(5).plusSeconds(1))
        val decision = useCase("emp-a")
        assertTrue(decision is PunchDecision.Recorded)
        assertEquals(PunchStatus.OUT, (decision as PunchDecision.Recorded).status)
    }

    @Test
    fun repeatWindowIsPerEmployee() = runTest {
        useCase("emp-a")
        advance(Duration.ofMinutes(1))
        assertTrue(useCase("emp-b") is PunchDecision.Recorded)
        assertEquals(PunchDecision.AlreadyRecorded, useCase("emp-a"))
    }

    @Test
    fun newDateDoesNotCutTheWindowShort() = runTest {
        clock.now = Instant.parse("2026-12-22T18:28:00Z")
        useCase("emp-a")
        clock.now = Instant.parse("2026-12-22T18:31:00Z")
        assertEquals(PunchDecision.AlreadyRecorded, useCase("emp-a"))
    }

    @Test
    fun clockMovedBackDoesNotBlockForever() {
        val last = Instant.parse("2026-12-22T10:00:00Z")
        assertEquals(false, RecordPunchUseCase.isRepeatScan(last, last.minusSeconds(3600)))
    }
}
