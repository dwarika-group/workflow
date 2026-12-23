package com.workflow.device.data.remote.dto

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class PunchDto(
    @SerialName("employee_id") val employeeId: String,
    val status: String,
    @SerialName("checked_at") val checkedAt: String,
)
