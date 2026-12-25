package com.workflow.device

import android.app.Application
import android.os.Build
import dagger.hilt.android.HiltAndroidApp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import com.workflow.device.data.face.FaceEmbedder
import com.workflow.device.data.face.FaceLiveness
import com.workflow.device.data.log.AppLog
import com.workflow.device.data.system.NetworkLog
import com.workflow.device.data.system.SystemEventLog
import com.workflow.device.di.ApplicationScope
import javax.inject.Inject

@HiltAndroidApp
class DeviceApplication : Application() {
    @Inject lateinit var embedder: FaceEmbedder

    @Inject lateinit var liveness: FaceLiveness

    @Inject lateinit var network: NetworkLog

    @Inject lateinit var system: SystemEventLog

    @Inject @ApplicationScope lateinit var scope: CoroutineScope

    override fun onCreate() {
        super.onCreate()
        val crashes = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            AppLog.error("Crash on thread ${thread.name}", error)
            crashes?.uncaughtException(thread, error)
        }
        val version = packageManager.getPackageInfo(packageName, 0).versionName
        AppLog.info("App started: version $version, Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT}), ${Build.MANUFACTURER} ${Build.MODEL}")
        network.start()
        system.start()
        scope.launch(Dispatchers.IO) {
            runCatching { embedder.warmUp() }.onFailure { AppLog.warn("Face model could not be loaded", it) }
            runCatching { liveness.warmUp() }.onFailure { AppLog.warn("Liveness model could not be loaded", it) }
            AppLog.info("Models warmed up")
        }
    }
}
