package workflow.attendance.ui.main

import androidx.compose.ui.graphics.Color
import workflow.attendance.ui.theme.Error
import workflow.attendance.ui.theme.Info
import workflow.attendance.ui.theme.OnError
import workflow.attendance.ui.theme.OnInfo
import workflow.attendance.ui.theme.OnSuccess
import workflow.attendance.ui.theme.OnWarning
import workflow.attendance.ui.theme.Success
import workflow.attendance.ui.theme.Warning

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
