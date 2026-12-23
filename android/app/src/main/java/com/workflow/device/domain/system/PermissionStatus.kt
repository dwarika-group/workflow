package com.workflow.device.domain.system

interface PermissionStatus {
    fun missing(): List<AppPermission>
}
