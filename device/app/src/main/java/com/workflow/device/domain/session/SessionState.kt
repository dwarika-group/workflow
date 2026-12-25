package com.workflow.device.domain.session

sealed interface SessionState {
    data object Loading : SessionState
    data class Paired(val deviceId: String, val deviceName: String, val timezone: String) : SessionState
    data class Unpaired(val endedMessage: String?) : SessionState
}
