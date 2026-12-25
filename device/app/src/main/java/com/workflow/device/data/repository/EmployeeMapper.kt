package com.workflow.device.data.repository

import com.workflow.device.data.local.db.EmployeeEntity
import com.workflow.device.data.remote.dto.EmployeeDto
import com.workflow.device.data.remote.dto.SocketEmployeeDto
import java.net.URLEncoder
import java.time.Instant
import java.nio.charset.StandardCharsets

object EmployeeMapper {
    fun photoUrl(api: String, deviceId: String, employeeId: String, photo: String?): String =
        if (photo.isNullOrEmpty()) "" else
            "${api.trimEnd('/')}/attendance/devices/$deviceId/employees/$employeeId/photo?v=" +
                URLEncoder.encode(photo, StandardCharsets.UTF_8.name()).replace("+", "%20")

    fun socketPhotoUrl(api: String, path: String?): String =
        if (path.isNullOrEmpty()) "" else api.trimEnd('/') + path

    fun fromServer(dto: EmployeeDto, api: String, deviceId: String): EmployeeEntity = EmployeeEntity(
        id = dto.id,
        name = dto.name.orEmpty(),
        designation = dto.designation?.takeIf { it.isNotEmpty() },
        photo = photoUrl(api, deviceId, dto.id, dto.photo),
        gender = dto.gender,
        birthDate = dto.birthDate,
        deletedAt = millis(dto.deletedAt),
        createdAt = millis(dto.createdAt) ?: 0,
        updatedAt = millis(dto.updatedAt) ?: 0,
    )

    fun fromSocket(dto: SocketEmployeeDto, existing: EmployeeEntity?, api: String): EmployeeEntity {
        val base = existing ?: EmployeeEntity(id = dto.id, name = dto.name.orEmpty())
        return base.copy(
            name = dto.name ?: base.name,
            designation = dto.designation?.takeIf { it.isNotEmpty() } ?: base.designation,
            gender = dto.gender,
            birthDate = dto.birthDate,
            createdAt = millis(dto.createdAt) ?: base.createdAt,
            updatedAt = millis(dto.updatedAt) ?: base.updatedAt,
            photo = socketPhotoUrl(api, dto.photo),
            deletedAt = millis(dto.deletedAt),
        )
    }

    fun millis(timestamp: String?): Long? =
        timestamp?.let { runCatching { Instant.parse(it).toEpochMilli() }.getOrNull() }
}
