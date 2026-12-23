package workflow.attendance.domain.attendance

import java.time.LocalDate

sealed interface PunchDecision {
    data class Recorded(
        val status: PunchStatus,
        val checkedAt: String,
        val date: LocalDate,
        val firstOfDay: Boolean,
    ) : PunchDecision
    data object AlreadyRecorded : PunchDecision
}
