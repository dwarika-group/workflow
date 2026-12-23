package com.workflow.device.ui.main

import com.workflow.device.data.sound.SoundEffect

fun soundEffectFor(message: KioskMessage?): SoundEffect? = when (message) {
    is KioskMessage.Recognised -> SoundEffect.SUCCESS
    is KioskMessage.AlreadyRecorded -> SoundEffect.WARNING
    KioskMessage.NotRecognised, KioskMessage.NotLive -> SoundEffect.ERROR
    else -> null
}
