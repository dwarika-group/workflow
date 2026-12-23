package com.workflow.device.ui.main

import com.workflow.device.data.sound.SoundEffect
import com.workflow.device.domain.attendance.PunchStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SoundCueTest {
    @Test
    fun `a check-in or check-out plays the success sound`() {
        assertEquals(SoundEffect.SUCCESS, soundEffectFor(KioskMessage.Recognised("Asha", PunchStatus.IN)))
        assertEquals(SoundEffect.SUCCESS, soundEffectFor(KioskMessage.Recognised("Asha", PunchStatus.OUT)))
    }

    @Test
    fun `a repeat scan inside the window plays the warning sound`() {
        assertEquals(SoundEffect.WARNING, soundEffectFor(KioskMessage.AlreadyRecorded("Asha")))
    }

    @Test
    fun `an unknown or spoofed face plays the error sound`() {
        assertEquals(SoundEffect.ERROR, soundEffectFor(KioskMessage.NotRecognised))
        assertEquals(SoundEffect.ERROR, soundEffectFor(KioskMessage.NotLive))
    }

    @Test
    fun `other messages stay silent`() {
        assertNull(soundEffectFor(null))
        assertNull(soundEffectFor(KioskMessage.CameraFailed))
        assertNull(soundEffectFor(KioskMessage.InvalidQr))
        assertNull(soundEffectFor(KioskMessage.WaitingForGps))
    }
}
