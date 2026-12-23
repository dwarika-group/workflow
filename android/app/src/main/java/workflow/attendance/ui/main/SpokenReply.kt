package workflow.attendance.ui.main

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import workflow.attendance.R
import workflow.attendance.data.speech.SpeechVoice
import workflow.attendance.data.speech.Utterance
import workflow.attendance.domain.attendance.Greeting

@Composable
fun spokenReply(message: KioskMessage?): List<Utterance> {
    if (message !is KioskMessage.Recognised) return emptyList()
    val text = stringResource(
        if (Greeting.BIRTHDAY in message.greetings) R.string.speech_birthday else R.string.speech_thank_you,
    )
    return listOf(Utterance(text, SpeechVoice.answering(message.gender)))
}
