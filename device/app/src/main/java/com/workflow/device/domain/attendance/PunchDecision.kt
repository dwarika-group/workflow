package com.workflow.device.domain.attendance

import java.time.Instant
import java.time.LocalDate

sealed interface PunchDecision {
    data class Recorded(
        val status: PunchStatus,
        val checkedAt: Instant,
        val date: LocalDate,
        val firstOfDay: Boolean,
    ) : PunchDecision
    data object AlreadyRecorded : PunchDecision
}
