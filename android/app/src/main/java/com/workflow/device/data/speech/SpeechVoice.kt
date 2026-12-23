package com.workflow.device.data.speech

enum class SpeechVoice {
    DEFAULT,
    FEMALE,
    MALE,
    ;

    companion object {
        fun answering(gender: String?): SpeechVoice = when (gender?.uppercase()) {
            "MALE" -> FEMALE
            "FEMALE" -> MALE
            else -> DEFAULT
        }
    }
}

data class Utterance(val text: String, val voice: SpeechVoice = SpeechVoice.DEFAULT)
