package com.workflow.device.data.system

import android.app.ActivityManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.os.StatFs
import android.os.SystemClock
import android.telephony.TelephonyManager
import com.workflow.device.data.log.AppLog
import com.workflow.device.data.repository.PunchRepository
import com.workflow.device.domain.attendance.DeviceZone
import com.workflow.device.domain.location.PositionMonitor
import com.workflow.device.domain.location.PositionState
import com.workflow.device.domain.system.VolumeStep
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.first
import org.json.JSONArray
import org.json.JSONObject
import java.net.Inet4Address
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.roundToInt
import kotlin.math.sqrt

@Singleton
class DeviceVitals @Inject constructor(
    @ApplicationContext private val context: Context,
    private val kiosk: KioskViewState,
    private val position: PositionMonitor,
    private val punches: PunchRepository,
    private val zone: DeviceZone,
) {
    private val sensors = context.getSystemService(SensorManager::class.java)
    private val audio = context.getSystemService(AudioManager::class.java)
    private val gravity = FloatArray(3)
    private val magnetic = FloatArray(3)
    private var hasGravity = false
    private var hasMagnetic = false
    private var listening = false

    private val listener = object : SensorEventListener {
        override fun onSensorChanged(event: SensorEvent) {
            synchronized(this@DeviceVitals) {
                when (event.sensor.type) {
                    Sensor.TYPE_ACCELEROMETER -> {
                        event.values.copyInto(gravity, endIndex = 3)
                        hasGravity = true
                    }
                    Sensor.TYPE_MAGNETIC_FIELD -> {
                        event.values.copyInto(magnetic, endIndex = 3)
                        hasMagnetic = true
                    }
                }
            }
        }

        override fun onAccuracyChanged(sensor: Sensor, accuracy: Int) = Unit
    }

    @Synchronized
    fun start() {
        if (listening) return
        listening = true
        listOf(Sensor.TYPE_ACCELEROMETER, Sensor.TYPE_MAGNETIC_FIELD).forEach { type ->
            val sensor = sensors?.getDefaultSensor(type)
            if (sensor == null) AppLog.info("Vitals: sensor $type is missing")
            else sensors.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
        }
    }

    @Synchronized
    fun stop() {
        if (!listening) return
        listening = false
        sensors?.unregisterListener(listener)
        hasGravity = false
        hasMagnetic = false
    }

    fun adjustVolume(raise: Boolean): Int? {
        audio?.let { manager ->
            val stream = AudioManager.STREAM_MUSIC
            val target = VolumeStep.targetIndex(
                manager.getStreamVolume(stream),
                manager.getStreamMinVolume(stream),
                manager.getStreamMaxVolume(stream),
                raise,
            )
            runCatching { manager.setStreamVolume(stream, target, 0) }
                .onFailure { AppLog.warn("Vitals: volume could not change", it) }
        }
        return volumePercent().also { AppLog.info("Vitals: volume ${if (raise) "raised" else "lowered"} to ${it ?: "unknown"}%") }
    }

    fun setRinger(mode: String): Boolean {
        val target = when (mode) {
            "RING" -> AudioManager.RINGER_MODE_NORMAL
            "VIBRATE" -> AudioManager.RINGER_MODE_VIBRATE
            "SILENT" -> AudioManager.RINGER_MODE_SILENT
            else -> return false
        }
        val manager = audio ?: return false
        if (!ringerControl()) {
            AppLog.warn("Vitals: sound mode unchanged, Do Not Disturb access is missing")
            return false
        }
        return runCatching { manager.ringerMode = target }
            .onFailure { AppLog.warn("Vitals: sound mode could not change", it) }
            .map { manager.ringerMode == target }
            .getOrDefault(false)
            .also { AppLog.info("Vitals: sound mode ${if (it) "set to" else "not set to"} $mode") }
    }

    private fun ringerControl(): Boolean =
        context.getSystemService(NotificationManager::class.java)?.isNotificationPolicyAccessGranted == true

    suspend fun snapshot(): JSONObject {
        val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val view = kiosk.view.value
        val (tilt, heading) = orientation()
        return JSONObject().apply {
            putOpt("battery_percent", battery?.let(::batteryPercent))
            put("battery_charging", (battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0)
            putOpt("battery_source", battery?.let(::batterySource))
            putOpt("battery_temperature", battery?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE)?.takeIf { it != Int.MIN_VALUE }?.let { it / 10.0 })
            putOpt("battery_health", battery?.let(::batteryHealth))
            putOpt("battery_voltage", battery?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1)?.takeIf { it > 0 })
            putOpt("volume_percent", volumePercent())
            putOpt("ringer_mode", ringerMode())
            put("ringer_control", ringerControl())
            putOpt("tilt_angle", tilt)
            putOpt("screen_heading", heading)
            putOpt("thermal_status", thermalStatus())
            put("widget", view.widget.name)
            put("faces", JSONArray(view.faces))
            put("device_time", System.currentTimeMillis())
            put("timezone", zone.zoneId().id)
            network(this)
            location(this)
            put("queued_punches", punches.observeQueued().first())
            memory(this)
            storage(this)
            put("uptime", SystemClock.elapsedRealtime())
            put("model", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
            put("android_version", Build.VERSION.RELEASE)
            putOpt("app_version", appVersion())
        }
    }

    private fun batteryPercent(intent: Intent): Int? {
        val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
        return if (level < 0 || scale <= 0) null else level * 100 / scale
    }

    private fun batterySource(intent: Intent): String? = when (intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0)) {
        BatteryManager.BATTERY_PLUGGED_AC -> "AC"
        BatteryManager.BATTERY_PLUGGED_USB -> "USB"
        BatteryManager.BATTERY_PLUGGED_WIRELESS -> "WIRELESS"
        BatteryManager.BATTERY_PLUGGED_DOCK -> "DOCK"
        else -> null
    }

    private fun batteryHealth(intent: Intent): String? = when (intent.getIntExtra(BatteryManager.EXTRA_HEALTH, 0)) {
        BatteryManager.BATTERY_HEALTH_GOOD -> "GOOD"
        BatteryManager.BATTERY_HEALTH_OVERHEAT -> "OVERHEAT"
        BatteryManager.BATTERY_HEALTH_DEAD -> "DEAD"
        BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE -> "OVER_VOLTAGE"
        BatteryManager.BATTERY_HEALTH_COLD -> "COLD"
        BatteryManager.BATTERY_HEALTH_UNSPECIFIED_FAILURE -> "FAILURE"
        else -> null
    }

    private fun volumePercent(): Int? {
        val manager = audio ?: return null
        val min = manager.getStreamMinVolume(AudioManager.STREAM_MUSIC)
        val max = manager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        if (max <= min) return null
        return ((manager.getStreamVolume(AudioManager.STREAM_MUSIC) - min) * 100.0 / (max - min)).roundToInt()
    }

    private fun ringerMode(): String? = when (audio?.ringerMode) {
        AudioManager.RINGER_MODE_NORMAL -> "RING"
        AudioManager.RINGER_MODE_VIBRATE -> "VIBRATE"
        AudioManager.RINGER_MODE_SILENT -> "SILENT"
        else -> null
    }

    private fun thermalStatus(): String? = when (context.getSystemService(PowerManager::class.java)?.currentThermalStatus) {
        PowerManager.THERMAL_STATUS_NONE -> "NONE"
        PowerManager.THERMAL_STATUS_LIGHT -> "LIGHT"
        PowerManager.THERMAL_STATUS_MODERATE -> "MODERATE"
        PowerManager.THERMAL_STATUS_SEVERE -> "SEVERE"
        PowerManager.THERMAL_STATUS_CRITICAL -> "CRITICAL"
        PowerManager.THERMAL_STATUS_EMERGENCY -> "EMERGENCY"
        PowerManager.THERMAL_STATUS_SHUTDOWN -> "SHUTDOWN"
        else -> null
    }

    @Synchronized
    private fun orientation(): Pair<Double?, Double?> {
        if (!hasGravity) return null to null
        val (x, y, z) = gravity
        val length = sqrt(x * x + y * y + z * z)
        if (length == 0f) return null to null
        val tilt = Math.toDegrees(acos((z / length).toDouble().coerceIn(-1.0, 1.0)))
        if (!hasMagnetic) return round(tilt) to null
        val rotation = FloatArray(9)
        if (!SensorManager.getRotationMatrix(rotation, null, gravity, magnetic)) return round(tilt) to null
        val (east, north) = if (tilt < FLAT_DEGREES) rotation[1] to rotation[4] else rotation[2] to rotation[5]
        if (east == 0f && north == 0f) return round(tilt) to null
        val heading = (Math.toDegrees(atan2(east.toDouble(), north.toDouble())) + 360) % 360
        return round(tilt) to round(heading)
    }

    private fun network(target: JSONObject) {
        val manager = context.getSystemService(ConnectivityManager::class.java)
        val network = manager?.activeNetwork
        val capabilities = network?.let(manager::getNetworkCapabilities)
        if (capabilities == null) {
            target.put("network_type", "NONE")
            return
        }
        val type = when {
            capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "WIFI"
            capabilities.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "CELLULAR"
            capabilities.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ETHERNET"
            else -> "OTHER"
        }
        target.put("network_type", type)
        val signal = capabilities.signalStrength.takeIf { it != NetworkCapabilities.SIGNAL_STRENGTH_UNSPECIFIED }
        target.putOpt("network_signal", signal)
        target.putOpt("network_level", networkLevel(type, signal))
        target.put("network_speed", capabilities.linkDownstreamBandwidthKbps)
        val address = runCatching { manager.getLinkProperties(network)?.linkAddresses }.getOrNull()
            ?.firstOrNull { it.address is Inet4Address }?.address?.hostAddress
        target.putOpt("network_ip", address)
    }

    private fun networkLevel(type: String, signal: Int?): Int? = runCatching {
        when (type) {
            "WIFI" -> {
                val wifi = context.getSystemService(WifiManager::class.java) ?: return@runCatching null
                signal ?: return@runCatching null
                val max = wifi.maxSignalLevel.takeIf { it > 0 } ?: return@runCatching null
                (wifi.calculateSignalLevel(signal) * MAX_BARS + max / 2) / max
            }
            "CELLULAR" -> context.getSystemService(TelephonyManager::class.java)?.signalStrength?.level
            "ETHERNET" -> MAX_BARS
            else -> null
        }
    }.getOrNull()

    private fun location(target: JSONObject) {
        val (status, distance) = when (val state = position.state.value) {
            PositionState.Unavailable -> "UNAVAILABLE" to null
            PositionState.Disabled -> "OFF" to null
            PositionState.Searching -> "SEARCHING" to null
            is PositionState.Locked -> "LOCKED" to state.distanceMeters
            is PositionState.Outside -> "OUTSIDE" to state.distanceMeters
        }
        target.put("location_status", status)
        target.putOpt("location_distance", distance?.roundToInt())
    }

    private fun memory(target: JSONObject) {
        val info = ActivityManager.MemoryInfo()
        context.getSystemService(ActivityManager::class.java)?.getMemoryInfo(info) ?: return
        target.put("memory_free", info.availMem)
        target.put("memory_total", info.totalMem)
    }

    private fun storage(target: JSONObject) {
        runCatching { StatFs(context.filesDir.absolutePath) }.getOrNull()?.let {
            target.put("storage_free", it.availableBytes)
            target.put("storage_total", it.totalBytes)
        }
    }

    private fun appVersion(): String? = runCatching {
        val info = context.packageManager.getPackageInfo(context.packageName, 0)
        "${info.versionName} (${info.longVersionCode})"
    }.getOrNull()

    private fun round(value: Double): Double = (value * 10).roundToInt() / 10.0

    private companion object {
        const val FLAT_DEGREES = 20.0
        const val MAX_BARS = 4
    }
}
