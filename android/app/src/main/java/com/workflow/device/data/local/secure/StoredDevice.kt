package com.workflow.device.data.local.secure

data class StoredDevice(
    val id: String,
    val api: String,
    val name: String,
    val timezone: String,
    val accessToken: String,
    val refreshToken: String,
)

data class DeviceProfile(
    val id: String,
    val api: String,
    val name: String,
    val timezone: String,
)
