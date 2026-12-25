package com.workflow.device.domain.attendance

import java.time.Instant

interface PunchLedger {
    suspend fun lastPunchAt(employeeId: String): Instant?
    suspend fun lastStatus(employeeId: String, from: Instant, until: Instant): PunchStatus?
    suspend fun record(punch: RecordedPunch)
}

data class RecordedPunch(
    val employeeId: String,
    val status: PunchStatus,
    val checkedAt: Instant,
    val punchedAt: Instant,
)
