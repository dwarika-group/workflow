package com.workflow.device.data.system

import android.app.role.RoleManager
import android.content.Context
import android.content.Intent

object AndroidHomeRole {
    fun isHeld(context: Context): Boolean {
        val roles = context.getSystemService(RoleManager::class.java) ?: return true
        return !roles.isRoleAvailable(RoleManager.ROLE_HOME) || roles.isRoleHeld(RoleManager.ROLE_HOME)
    }

    fun requestIntent(context: Context): Intent? =
        context.getSystemService(RoleManager::class.java)?.createRequestRoleIntent(RoleManager.ROLE_HOME)
}
