package com.workflow.device.data.location

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.location.LocationRequest
import androidx.core.content.ContextCompat
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import com.workflow.device.data.log.AppLog
import com.workflow.device.domain.location.GeoFix
import com.workflow.device.domain.location.PositionLock
import com.workflow.device.domain.location.PositionMonitor
import com.workflow.device.domain.location.PositionState
import java.util.concurrent.Executors
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class DevicePositionMonitor @Inject constructor(
    @ApplicationContext private val context: Context,
) : PositionMonitor {
    private val manager = context.getSystemService(LocationManager::class.java)
    private val lock = PositionLock()
    private val executor = Executors.newSingleThreadExecutor()
    private val mutable = MutableStateFlow<PositionState>(PositionState.Unavailable)
    override val state: StateFlow<PositionState> = mutable.asStateFlow()
    private var started = false

    private val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            val next = lock.onFix(GeoFix(location.latitude, location.longitude, location.accuracy.toDouble()))
            if (next::class != mutable.value::class) {
                AppLog.info("Location: ${next::class.simpleName}, accuracy ${location.accuracy.toInt()} m from ${location.provider}")
            }
            synchronized(this@DevicePositionMonitor) { mutable.value = next }
        }

        override fun onProviderDisabled(provider: String) {
            AppLog.info("Location provider off: $provider")
            refreshEnabled()
        }

        override fun onProviderEnabled(provider: String) {
            AppLog.info("Location provider on: $provider")
            refreshEnabled()
        }
    }

    private val modeReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            refreshEnabled()
        }
    }

    @Synchronized
    override fun start() {
        if (started) return
        if (!hasPermission()) {
            AppLog.info("Location not started: permission missing")
            mutable.value = PositionState.Unavailable
            return
        }
        started = true
        mutable.value = if (manager.isLocationEnabled) PositionState.Searching else PositionState.Disabled
        ContextCompat.registerReceiver(
            context,
            modeReceiver,
            IntentFilter(LocationManager.MODE_CHANGED_ACTION),
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        request()
    }

    @SuppressLint("MissingPermission")
    private fun request() {
        val provider = when {
            manager.hasProvider(LocationManager.FUSED_PROVIDER) -> LocationManager.FUSED_PROVIDER
            else -> LocationManager.GPS_PROVIDER
        }
        val request = LocationRequest.Builder(UPDATE_INTERVAL_MS)
            .setQuality(LocationRequest.QUALITY_HIGH_ACCURACY)
            .setMinUpdateIntervalMillis(UPDATE_INTERVAL_MS / 2)
            .build()
        try {
            manager.requestLocationUpdates(provider, request, executor, listener)
            AppLog.info("Location updates started from $provider")
        } catch (error: Exception) {
            AppLog.warn("Location updates could not start", error)
        }
    }

    @Synchronized
    private fun refreshEnabled() {
        mutable.value = when {
            !manager.isLocationEnabled -> PositionState.Disabled
            mutable.value == PositionState.Disabled -> lock.onSignalLost()
            else -> mutable.value
        }
    }

    private fun hasPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED

    private companion object {
        const val UPDATE_INTERVAL_MS = 5_000L
    }
}
