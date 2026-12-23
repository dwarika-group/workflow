package workflow.attendance.domain.pairing

sealed interface PairingResult {
    data class Paired(val deviceName: String) : PairingResult
    data object InvalidQr : PairingResult
    data object OtherDevice : PairingResult
    data class Rejected(val message: String, val expired: Boolean) : PairingResult
    data object Unreachable : PairingResult
}
