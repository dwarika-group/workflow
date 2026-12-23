package com.workflow.device.ui.main

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.workflow.device.R
import com.workflow.device.data.speech.SpeechVoice
import com.workflow.device.data.speech.Utterance
import com.workflow.device.domain.attendance.Greeting

@Composable
fun spokenReply(message: KioskMessage?): List<Utterance> {
    if (message !is KioskMessage.Recognised) return emptyList()
    val text = stringResource(
        if (Greeting.BIRTHDAY in message.greetings) R.string.speech_birthday else R.string.speech_thank_you,
    )
    return listOf(Utterance(text, SpeechVoice.answering(message.gender)))
}
