package com.workflow.device.domain.pairing

interface DevicePairing {
    suspend fun pair(payload: PairingPayload): PairingResult
    fun knownDeviceId(): String?
}
