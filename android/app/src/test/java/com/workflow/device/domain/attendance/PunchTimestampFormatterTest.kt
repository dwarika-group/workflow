package com.workflow.device.domain.attendance

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class PunchTimestampFormatterTest {
    @Test
    fun formatsLocalTimeInDeviceZoneWithoutOffsetOrMillis() {
        val instant = Instant.parse("2026-12-22T03:44:05.987Z")
        assertEquals("2026-12-22T09:14:05", PunchTimestampFormatter.format(instant, ZoneId.of("Asia/Kolkata")))
    }

    @Test
    fun usesDeviceZoneForTheDate() {
        val instant = Instant.parse("2026-12-22T20:00:00Z")
        assertEquals(LocalDate.of(2026, 12, 23), PunchTimestampFormatter.localDate(instant, ZoneId.of("Asia/Kolkata")))
        assertEquals(LocalDate.of(2026, 12, 22), PunchTimestampFormatter.localDate(instant, ZoneId.of("America/New_York")))
    }

    @Test
    fun formatsDateKey() {
        assertEquals("2026-01-05", PunchTimestampFormatter.dateKey(LocalDate.of(2026, 1, 5)))
    }
}
