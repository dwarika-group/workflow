package workflow.attendance.domain.session

sealed interface SessionState {
    data object Loading : SessionState
    data class Paired(val deviceId: String, val deviceName: String) : SessionState
    data class Unpaired(val endedMessage: String?) : SessionState
}
