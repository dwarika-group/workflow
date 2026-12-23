package workflow.attendance.domain.attendance

import java.time.Instant

interface PunchLedger {
    suspend fun lastPunchAt(employeeId: String): Instant?
    suspend fun lastStatus(employeeId: String, date: String): PunchStatus?
    suspend fun record(punch: RecordedPunch)
}

data class RecordedPunch(
    val employeeId: String,
    val date: String,
    val status: PunchStatus,
    val checkedAt: String,
    val punchedAt: Instant,
)
