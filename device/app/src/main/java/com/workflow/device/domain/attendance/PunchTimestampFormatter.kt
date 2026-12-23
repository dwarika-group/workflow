package com.workflow.device.domain.attendance

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

object PunchTimestampFormatter {
    const val PATTERN = "yyyy-MM-dd'T'HH:mm:ss"
    private val TIMESTAMP = DateTimeFormatter.ofPattern(PATTERN, Locale.ROOT)
    private val DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd", Locale.ROOT)

    fun format(instant: Instant, zone: ZoneId): String =
        TIMESTAMP.format(instant.truncatedTo(ChronoUnit.SECONDS).atZone(zone))

    fun localDate(instant: Instant, zone: ZoneId): LocalDate = instant.atZone(zone).toLocalDate()

    fun dateKey(date: LocalDate): String = DATE.format(date)
}
