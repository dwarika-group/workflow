package com.workflow.device.data.remote.dto

import kotlinx.serialization.Serializable

@Serializable
data class PairedDeviceDto(
    val device: DeviceDto,
)

@Serializable
data class DeviceDto(
    val id: String,
    val name: String,
    val timezone: String,
)

@Serializable
data class PairingCodeDto(
    val code: String,
)
