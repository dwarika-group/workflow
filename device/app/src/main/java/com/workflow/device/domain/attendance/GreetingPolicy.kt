package com.workflow.device.domain.attendance

import java.time.LocalDate

object GreetingPolicy {
    private val DATE = Regex("^(\\d{4})-(\\d{2})-(\\d{2})")

    fun greetings(birthDate: String?, today: LocalDate): List<Greeting> =
        if (isBirthday(birthDate, today)) listOf(Greeting.BIRTHDAY) else emptyList()

    fun isBirthday(birthDate: String?, today: LocalDate): Boolean {
        val match = birthDate?.let { DATE.find(it.trim()) } ?: return false
        val month = match.groupValues[2].toInt()
        val day = match.groupValues[3].toInt()
        return month == today.monthValue && day == today.dayOfMonth
    }
}
