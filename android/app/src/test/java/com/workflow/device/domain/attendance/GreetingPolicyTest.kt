package com.workflow.device.domain.attendance

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class GreetingPolicyTest {
    private val today = LocalDate.of(2026, 12, 22)

    @Test
    fun birthdayMatchesMonthAndDayOfServerDate() {
        assertTrue(GreetingPolicy.isBirthday("1990-12-22T00:00:00.000Z", today))
        assertTrue(GreetingPolicy.isBirthday("1990-12-22", today))
    }

    @Test
    fun otherDaysAndMissingDatesAreNotBirthdays() {
        assertFalse(GreetingPolicy.isBirthday("1990-12-23T00:00:00.000Z", today))
        assertFalse(GreetingPolicy.isBirthday("1990-11-22", today))
        assertFalse(GreetingPolicy.isBirthday(null, today))
        assertFalse(GreetingPolicy.isBirthday("not a date", today))
    }

    @Test
    fun leapDayOnlyMatchesTheTwentyNinth() {
        assertFalse(GreetingPolicy.isBirthday("2000-02-29", LocalDate.of(2027, 2, 28)))
        assertTrue(GreetingPolicy.isBirthday("2000-02-29", LocalDate.of(2028, 2, 29)))
    }

    @Test
    fun womensDayGreetsOnlyWomen() {
        val day = LocalDate.of(2027, 3, 8)
        assertEquals(listOf(Greeting.WOMENS_DAY), GreetingPolicy.greetings(null, "FEMALE", day))
        assertEquals(emptyList<Greeting>(), GreetingPolicy.greetings(null, "MALE", day))
        assertEquals(emptyList<Greeting>(), GreetingPolicy.greetings(null, "OTHER", day))
    }

    @Test
    fun mensDayGreetsOnlyMen() {
        val day = LocalDate.of(2026, 11, 19)
        assertEquals(listOf(Greeting.MENS_DAY), GreetingPolicy.greetings(null, "MALE", day))
        assertEquals(emptyList<Greeting>(), GreetingPolicy.greetings(null, "FEMALE", day))
        assertEquals(emptyList<Greeting>(), GreetingPolicy.greetings(null, null, day))
    }

    @Test
    fun birthdayComesBeforeTheDayGreeting() {
        assertEquals(
            listOf(Greeting.BIRTHDAY, Greeting.WOMENS_DAY),
            GreetingPolicy.greetings("1995-03-08", "FEMALE", LocalDate.of(2027, 3, 8)),
        )
    }
}
