package com.workflow.device.data.system

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.location.LocationManager
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import dagger.hilt.android.qualifiers.ApplicationContext
import com.workflow.device.domain.system.AppPermission
import com.workflow.device.domain.system.PermissionStatus
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AndroidPermissionStatus @Inject constructor(
    @ApplicationContext private val context: Context,
) : PermissionStatus {
    override fun missing(): List<AppPermission> = buildList {
        if (!granted(Manifest.permission.CAMERA)) add(AppPermission.CAMERA)
        if (!granted(Manifest.permission.ACCESS_FINE_LOCATION)) add(AppPermission.PRECISE_LOCATION)
        if (!LocationManagerCompat.isLocationEnabled(context.getSystemService(LocationManager::class.java))) {
            add(AppPermission.LOCATION_SERVICE)
        }
        if (!context.packageManager.isAutoRevokeWhitelisted) add(AppPermission.AUTO_RESET)
        if (context.getSystemService(NotificationManager::class.java)?.isNotificationPolicyAccessGranted != true) {
            add(AppPermission.DO_NOT_DISTURB)
        }
        if (!AndroidHomeRole.isHeld(context)) add(AppPermission.HOME)
    }

    private fun granted(permission: String) =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    companion object {
        fun runtimeFor(permission: AppPermission): Array<String> = when (permission) {
            AppPermission.CAMERA -> arrayOf(Manifest.permission.CAMERA)
            AppPermission.PRECISE_LOCATION -> arrayOf(
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION,
            )
            else -> emptyArray()
        }
    }
}
