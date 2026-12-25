package com.workflow.device.data.system

import android.content.BroadcastReceiver
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.media.AudioManager
import android.os.BatteryManager
import android.os.PowerManager
import androidx.core.content.ContextCompat
import com.workflow.device.data.log.AppLog
import dagger.hilt.android.qualifiers.ApplicationContext
import java.util.TimeZone
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class SystemEventLog @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    @Volatile
    private var started = false

    fun start() {
        if (started) return
        started = true
        val filter = IntentFilter().apply { EVENTS.keys.forEach(::addAction) }
        runCatching { ContextCompat.registerReceiver(context, receiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED) }
            .onFailure { AppLog.warn("System events could not be watched", it) }
        val power = context.getSystemService(PowerManager::class.java)
        if (power != null) {
            AppLog.info("thermal: ${thermalName(power.currentThermalStatus)}, battery saver: ${onOff(power.isPowerSaveMode)}, doze: ${onOff(power.isDeviceIdleMode)}")
            runCatching { power.addThermalStatusListener(ContextCompat.getMainExecutor(context)) { status -> onThermal(status) } }
                .onFailure { AppLog.warn("Thermal status could not be watched", it) }
        }
        context.registerComponentCallbacks(memory)
    }

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            onEvent(intent)
        }
    }

    private fun onEvent(intent: Intent) {
        val power = context.getSystemService(PowerManager::class.java)
        val event = EVENTS[intent.action] ?: return
        val detail = when (intent.action) {
            Intent.ACTION_POWER_CONNECTED, Intent.ACTION_POWER_DISCONNECTED, Intent.ACTION_BATTERY_LOW, Intent.ACTION_BATTERY_OKAY -> "battery: ${batteryPercent()}%"
            PowerManager.ACTION_POWER_SAVE_MODE_CHANGED -> "battery saver: ${onOff(power?.isPowerSaveMode == true)}"
            PowerManager.ACTION_DEVICE_IDLE_MODE_CHANGED -> "doze: ${onOff(power?.isDeviceIdleMode == true)}"
            Intent.ACTION_AIRPLANE_MODE_CHANGED -> "airplane mode: ${onOff(intent.getBooleanExtra("state", false))}"
            Intent.ACTION_TIMEZONE_CHANGED -> "time zone: ${TimeZone.getDefault().id}"
            AudioManager.RINGER_MODE_CHANGED_ACTION -> "sound: ${ringerName(intent.getIntExtra(AudioManager.EXTRA_RINGER_MODE, -1))}"
            Intent.ACTION_HEADSET_PLUG -> "headset: ${if (intent.getIntExtra("state", 0) == 1) "plugged in" else "unplugged"}"
            Intent.ACTION_LOCALE_CHANGED -> "locale: ${context.resources.configuration.locales[0]}"
            else -> null
        }
        val text = if (detail == null) event else "$event, $detail"
        if (intent.action in WARNINGS) AppLog.warn(text) else AppLog.info(text)
    }

    private fun onThermal(status: Int) {
        val text = "thermal: ${thermalName(status)}"
        if (status >= PowerManager.THERMAL_STATUS_MODERATE) AppLog.warn(text) else AppLog.info(text)
    }

    private val memory = object : ComponentCallbacks2 {
        override fun onTrimMemory(level: Int) {
            val text = "memory: ${trimName(level)}, free: ${freeMemoryMb()} MB"
            if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) AppLog.warn(text) else AppLog.info(text)
        }

        override fun onConfigurationChanged(configuration: Configuration) {
            val orientation = if (configuration.orientation == Configuration.ORIENTATION_LANDSCAPE) "landscape" else "portrait"
            AppLog.info("orientation: $orientation, screen: ${configuration.screenWidthDp}x${configuration.screenHeightDp} dp, font scale: ${configuration.fontScale}")
        }

        @Deprecated("Replaced by onTrimMemory")
        override fun onLowMemory() {
            AppLog.warn("memory: low, free: ${freeMemoryMb()} MB")
        }
    }

    private fun batteryPercent(): Int =
        context.getSystemService(BatteryManager::class.java)?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: -1

    private fun freeMemoryMb(): Long {
        val runtime = Runtime.getRuntime()
        return (runtime.maxMemory() - (runtime.totalMemory() - runtime.freeMemory())) / (1024 * 1024)
    }

    private fun onOff(value: Boolean) = if (value) "on" else "off"

    private fun thermalName(status: Int) = when (status) {
        PowerManager.THERMAL_STATUS_NONE -> "none"
        PowerManager.THERMAL_STATUS_LIGHT -> "light"
        PowerManager.THERMAL_STATUS_MODERATE -> "moderate"
        PowerManager.THERMAL_STATUS_SEVERE -> "severe"
        PowerManager.THERMAL_STATUS_CRITICAL -> "critical"
        PowerManager.THERMAL_STATUS_EMERGENCY -> "emergency"
        PowerManager.THERMAL_STATUS_SHUTDOWN -> "shutdown"
        else -> "unknown"
    }

    private fun ringerName(mode: Int) = when (mode) {
        AudioManager.RINGER_MODE_NORMAL -> "ring"
        AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
        AudioManager.RINGER_MODE_SILENT -> "silent"
        else -> "unknown"
    }

    @Suppress("DEPRECATION")
    private fun trimName(level: Int) = when (level) {
        ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN -> "app hidden"
        ComponentCallbacks2.TRIM_MEMORY_RUNNING_MODERATE -> "running moderate"
        ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW -> "running low"
        ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL -> "running critical"
        ComponentCallbacks2.TRIM_MEMORY_BACKGROUND -> "background"
        ComponentCallbacks2.TRIM_MEMORY_MODERATE -> "moderate"
        ComponentCallbacks2.TRIM_MEMORY_COMPLETE -> "complete"
        else -> "level $level"
    }

    private companion object {
        val EVENTS = mapOf(
            Intent.ACTION_SCREEN_ON to "Screen turned on",
            Intent.ACTION_SCREEN_OFF to "Screen turned off",
            Intent.ACTION_USER_PRESENT to "Phone unlocked",
            Intent.ACTION_POWER_CONNECTED to "Charger connected",
            Intent.ACTION_POWER_DISCONNECTED to "Charger disconnected",
            Intent.ACTION_BATTERY_LOW to "Battery is low",
            Intent.ACTION_BATTERY_OKAY to "Battery is okay again",
            PowerManager.ACTION_POWER_SAVE_MODE_CHANGED to "Battery saver changed",
            PowerManager.ACTION_DEVICE_IDLE_MODE_CHANGED to "Doze changed",
            Intent.ACTION_AIRPLANE_MODE_CHANGED to "Airplane mode changed",
            Intent.ACTION_TIME_CHANGED to "Clock was set",
            Intent.ACTION_TIMEZONE_CHANGED to "Time zone changed",
            Intent.ACTION_DATE_CHANGED to "Date changed",
            Intent.ACTION_LOCALE_CHANGED to "Language changed",
            AudioManager.RINGER_MODE_CHANGED_ACTION to "Sound mode changed",
            Intent.ACTION_HEADSET_PLUG to "Headset changed",
        )
        val WARNINGS = setOf(
            Intent.ACTION_SCREEN_OFF,
            Intent.ACTION_POWER_DISCONNECTED,
            Intent.ACTION_BATTERY_LOW,
            Intent.ACTION_AIRPLANE_MODE_CHANGED,
        )
    }
}
