package com.workflow.device.domain.pairing

import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PairDeviceUseCaseTest {
    private val qrId = "cm4x9k2ab0000qwerty12345"
    private val qr = """{"id":"$qrId","code":"${"c".repeat(64)}","api":"https://api.example.com"}"""

    private class FakePairing(private val known: String?) : DevicePairing {
        val calls = mutableListOf<PairingPayload>()
        override suspend fun pair(payload: PairingPayload): PairingResult {
            calls += payload
            return PairingResult.Paired("Front Gate")
        }

        override fun knownDeviceId(): String? = known
    }

    @Test
    fun firstPairingIsAllowed() = runTest {
        val pairing = FakePairing(known = null)
        assertEquals(PairingResult.Paired("Front Gate"), PairDeviceUseCase(pairing)(qr))
    }

    @Test
    fun rescanOfSameDeviceIsAllowed() = runTest {
        val pairing = FakePairing(known = qrId)
        assertEquals(PairingResult.Paired("Front Gate"), PairDeviceUseCase(pairing)(qr))
    }

    @Test
    fun qrOfAnotherDeviceIsRefusedWithoutCallingServer() = runTest {
        val pairing = FakePairing(known = "cm9otherdevice0000000000")
        assertEquals(PairingResult.OtherDevice, PairDeviceUseCase(pairing)(qr))
        assertTrue(pairing.calls.isEmpty())
    }
}
