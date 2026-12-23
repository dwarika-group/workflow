package com.workflow.device.domain.pairing

import javax.inject.Inject

class PairDeviceUseCase @Inject constructor(
    private val pairing: DevicePairing,
) {
    suspend operator fun invoke(raw: String): PairingResult {
        val payload = PairingPayloadParser.parse(raw) ?: return PairingResult.InvalidQr
        val known = pairing.knownDeviceId()
        if (known != null && known != payload.id) return PairingResult.OtherDevice
        return pairing.pair(payload)
    }
}
