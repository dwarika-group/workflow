package com.workflow.device.data.speech

import android.content.Context
import android.os.Handler
import android.os.HandlerThread
import android.speech.tts.TextToSpeech
import android.speech.tts.Voice
import dagger.hilt.android.qualifiers.ApplicationContext
import com.workflow.device.data.log.AppLog
import java.util.Locale
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class MessageSpeaker @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val thread = HandlerThread(THREAD_NAME).apply { start() }
    private val handler = Handler(thread.looper)
    private var engine: TextToSpeech? = null
    private var ready = false
    private var pending: List<Utterance> = emptyList()
    private var defaultVoice: Voice? = null
    private val voices = mutableMapOf<SpeechVoice, Voice?>()

    init {
        handler.post {
            engine = TextToSpeech(context) { status -> handler.post { onReady(status) } }
        }
    }

    fun speak(utterances: List<Utterance>) {
        if (utterances.isEmpty()) return
        handler.post {
            if (ready) say(utterances) else pending = utterances
        }
    }

    private fun onReady(status: Int) {
        val tts = engine ?: return
        if (status != TextToSpeech.SUCCESS) {
            AppLog.warn("Text to speech could not start")
            return
        }
        val language = tts.setLanguage(Locale.getDefault())
        if (language == TextToSpeech.LANG_MISSING_DATA || language == TextToSpeech.LANG_NOT_SUPPORTED) {
            AppLog.warn("Text to speech language unavailable, using engine default")
        }
        defaultVoice = tts.voice
        runCatching { tts.voices }.getOrNull().orEmpty().sortedBy { it.name }.forEach { voice ->
            AppLog.info(
                "Voice available: ${voice.name} (${voice.locale}), quality ${voice.quality}, " +
                    "network ${voice.isNetworkConnectionRequired}, features ${voice.features.orEmpty().sorted()}",
            )
        }
        voices[SpeechVoice.FEMALE] = findVoice(tts, FEMALE_MARKERS)
        voices[SpeechVoice.MALE] = findVoice(tts, MALE_MARKERS)
        AppLog.info(
            "Text to speech voices: female ${if (voices[SpeechVoice.FEMALE] != null) "found" else "by pitch"}, " +
                "male ${if (voices[SpeechVoice.MALE] != null) "found" else "by pitch"}",
        )
        ready = true
        val queued = pending
        pending = emptyList()
        if (queued.isNotEmpty()) say(queued)
    }

    private fun say(utterances: List<Utterance>) {
        val tts = engine ?: return
        utterances.forEachIndexed { index, utterance ->
            apply(tts, utterance.voice)
            AppLog.info("Speech: \"${utterance.text}\" as ${utterance.voice}, voice ${tts.voice?.name}, rate $SPEECH_RATE, pitch ${pitchFor(utterance.voice)}")
            val mode = if (index == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD
            tts.speak(utterance.text, mode, null, "$UTTERANCE_PREFIX$index")
        }
    }

    private fun apply(tts: TextToSpeech, voice: SpeechVoice) {
        val matched = voices[voice]
        val chosen = matched ?: defaultVoice
        if (chosen != null && tts.voice != chosen) tts.setVoice(chosen)
        tts.setSpeechRate(SPEECH_RATE)
        tts.setPitch(pitchFor(voice))
    }

    private fun pitchFor(voice: SpeechVoice): Float = when (voice) {
        SpeechVoice.DEFAULT -> NORMAL_PITCH
        SpeechVoice.FEMALE -> if (voices[voice] != null) FEMALE_PITCH else FALLBACK_FEMALE_PITCH
        SpeechVoice.MALE -> if (voices[voice] != null) MALE_PITCH else FALLBACK_MALE_PITCH
    }

    private fun findVoice(tts: TextToSpeech, markers: List<String>): Voice? {
        val language = (tts.voice ?: tts.defaultVoice)?.locale?.language ?: Locale.getDefault().language
        val candidates = runCatching { tts.voices }.getOrNull().orEmpty().filter { voice ->
            voice.locale.language == language &&
                !voice.isNetworkConnectionRequired &&
                TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in voice.features.orEmpty()
        }
        return candidates.filter { voice ->
            val label = (voice.name + " " + voice.features.orEmpty().joinToString(" ")).lowercase()
            markers.any { marker -> Regex("\\b$marker\\b").containsMatchIn(label) }
        }.maxByOrNull { it.quality }
    }

    private companion object {
        const val THREAD_NAME = "speech"
        const val UTTERANCE_PREFIX = "message-"
        const val SPEECH_RATE = 0.85f
        const val NORMAL_PITCH = 1f
        const val FEMALE_PITCH = 0.95f
        const val MALE_PITCH = 0.9f
        const val FALLBACK_FEMALE_PITCH = 1.05f
        const val FALLBACK_MALE_PITCH = 0.8f
        val FEMALE_MARKERS = listOf("female", "woman")
        val MALE_MARKERS = listOf("male", "man")
    }
}
