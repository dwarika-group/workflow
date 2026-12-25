package com.workflow.device.data.sound

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import dagger.hilt.android.qualifiers.ApplicationContext
import com.workflow.device.R
import com.workflow.device.data.log.AppLog
import javax.inject.Inject
import javax.inject.Singleton

enum class SoundEffect(val resource: Int, val millis: Long) {
    SUCCESS(R.raw.sfx_success, 600),
    WARNING(R.raw.sfx_warning, 450),
    ERROR(R.raw.sfx_error, 550),
    LOW_BATTERY(R.raw.sfx_low_battery, 1200),
}

@Singleton
class SoundEffects @Inject constructor(
    @ApplicationContext context: Context,
) {
    private val pool = SoundPool.Builder()
        .setMaxStreams(1)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build(),
        )
        .build()
    private val loaded = mutableSetOf<Int>()
    private val sounds = SoundEffect.entries.associateWith { pool.load(context, it.resource, 1) }

    init {
        pool.setOnLoadCompleteListener { _, id, status ->
            if (status == 0) synchronized(loaded) { loaded += id } else AppLog.warn("Sound $id could not load (status $status)")
        }
    }

    fun play(effect: SoundEffect) {
        val id = sounds.getValue(effect)
        if (synchronized(loaded) { id in loaded }) {
            AppLog.info("Sound: $effect")
            pool.play(id, 1f, 1f, 1, 0, 1f)
        } else {
            AppLog.warn("Sound $effect skipped, not loaded yet")
        }
    }
}
