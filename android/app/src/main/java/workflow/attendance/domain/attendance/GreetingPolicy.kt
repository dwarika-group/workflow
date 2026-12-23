package workflow.attendance.domain.attendance

import java.time.LocalDate
import java.time.MonthDay

object GreetingPolicy {
    val WOMENS_DAY: MonthDay = MonthDay.of(3, 8)
    val MENS_DAY: MonthDay = MonthDay.of(11, 19)
    private val DATE = Regex("^(\\d{4})-(\\d{2})-(\\d{2})")

    fun greetings(birthDate: String?, gender: String?, today: LocalDate): List<Greeting> = buildList {
        if (isBirthday(birthDate, today)) add(Greeting.BIRTHDAY)
        val day = MonthDay.from(today)
        when (gender?.uppercase()) {
            "FEMALE" -> if (day == WOMENS_DAY) add(Greeting.WOMENS_DAY)
            "MALE" -> if (day == MENS_DAY) add(Greeting.MENS_DAY)
        }
    }

    fun isBirthday(birthDate: String?, today: LocalDate): Boolean {
        val match = birthDate?.let { DATE.find(it.trim()) } ?: return false
        val month = match.groupValues[2].toInt()
        val day = match.groupValues[3].toInt()
        return month == today.monthValue && day == today.dayOfMonth
    }
}
