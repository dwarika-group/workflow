package com.workflow.device.domain.face

interface AvatarSource {
    fun avatar(employeeId: String): String?
}
