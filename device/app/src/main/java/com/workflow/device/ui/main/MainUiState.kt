package com.workflow.device.ui.main

import com.workflow.device.domain.system.AppPermission

data class MainUiState(
    val mode: KioskMode = KioskMode.LOADING,
    val cameraOn: Boolean = false,
    val lens: CameraLens = CameraLens.BACK,
    val cameraAttempt: Int = 0,
    val faceScanEnabled: Boolean = false,
    val faceInView: Boolean = false,
    val setupCaptureEnabled: Boolean = false,
    val setupProgress: Float? = null,
    val message: KioskMessage? = null,
    val idleAllowed: Boolean = false,
    val screensavers: List<String> = emptyList(),
    val screensaverOn: Boolean = false,
    val deviceName: String? = null,
) {
    val tone: Tone get() = message?.tone ?: Tone.INFO
}

enum class KioskMode {
    LOADING,
    PAIRING,
    ATTENDANCE,
}

enum class CameraLens {
    BACK,
    FRONT,
}

sealed interface MainEffect {
    data class RequestPermission(val permission: AppPermission) : MainEffect
    data object OpenSettings : MainEffect
    data object OpenAutoResetSettings : MainEffect
    data object OpenDoNotDisturbSettings : MainEffect
    data object OpenLocationSettings : MainEffect
    data object RequestHomeRole : MainEffect
}
