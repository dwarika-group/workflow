package com.workflow.device.ui.main

import androidx.compose.ui.graphics.Color
import com.workflow.device.ui.theme.Error
import com.workflow.device.ui.theme.Info
import com.workflow.device.ui.theme.OnError
import com.workflow.device.ui.theme.OnInfo
import com.workflow.device.ui.theme.OnSuccess
import com.workflow.device.ui.theme.OnWarning
import com.workflow.device.ui.theme.Success
import com.workflow.device.ui.theme.Warning

fun Tone.color(): Color = when (this) {
    Tone.INFO -> Info
    Tone.SUCCESS -> Success
    Tone.WARNING -> Warning
    Tone.ERROR -> Error
}

fun Tone.contentColor(): Color = when (this) {
    Tone.INFO -> OnInfo
    Tone.SUCCESS -> OnSuccess
    Tone.WARNING -> OnWarning
    Tone.ERROR -> OnError
}

