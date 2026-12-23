package workflow.attendance.ui.main

data class MainUiState(
    val mode: KioskMode = KioskMode.LOADING,
    val cameraOn: Boolean = false,
    val lens: CameraLens = CameraLens.BACK,
    val faceScanEnabled: Boolean = false,
    val faceInView: Boolean = false,
    val message: KioskMessage? = null,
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
    data object RequestPermissions : MainEffect
    data object OpenSettings : MainEffect
    data object OpenStorageAccess : MainEffect
    data object OpenAutoResetSettings : MainEffect
    data object RequestHomeRole : MainEffect
}
