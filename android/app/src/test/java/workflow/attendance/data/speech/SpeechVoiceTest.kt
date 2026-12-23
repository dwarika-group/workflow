package workflow.attendance.data.speech

import org.junit.Assert.assertEquals
import org.junit.Test

class SpeechVoiceTest {
    @Test
    fun answersWithTheOppositeVoice() {
        assertEquals(SpeechVoice.FEMALE, SpeechVoice.answering("MALE"))
        assertEquals(SpeechVoice.MALE, SpeechVoice.answering("FEMALE"))
        assertEquals(SpeechVoice.DEFAULT, SpeechVoice.answering("OTHER"))
        assertEquals(SpeechVoice.DEFAULT, SpeechVoice.answering(null))
    }
}
