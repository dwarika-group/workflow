package workflow.attendance.domain.pairing

interface DevicePairing {
    suspend fun pair(payload: PairingPayload): PairingResult
    fun knownDeviceId(): String?
}
