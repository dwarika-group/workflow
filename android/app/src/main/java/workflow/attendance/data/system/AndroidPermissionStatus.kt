package workflow.attendance.data.system

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Environment
import androidx.core.content.ContextCompat
import dagger.hilt.android.qualifiers.ApplicationContext
import workflow.attendance.domain.system.AppPermission
import workflow.attendance.domain.system.PermissionStatus
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AndroidPermissionStatus @Inject constructor(
    @ApplicationContext private val context: Context,
) : PermissionStatus {
    override fun missing(): List<AppPermission> = buildList {
        if (!granted(Manifest.permission.CAMERA)) add(AppPermission.CAMERA)
        if (!granted(Manifest.permission.ACCESS_FINE_LOCATION)) add(AppPermission.PRECISE_LOCATION)
        if (!Environment.isExternalStorageManager()) add(AppPermission.STORAGE)
        if (!context.packageManager.isAutoRevokeWhitelisted) add(AppPermission.AUTO_RESET)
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
