package com.workflow.device.data.repository

import com.workflow.device.data.local.db.EmployeeEntity
import com.workflow.device.data.remote.dto.EmployeeDto
import com.workflow.device.data.remote.dto.SocketEmployeeDto
import java.net.URLEncoder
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
        phoneCode = dto.phoneCode.orEmpty(),
        phone = dto.phone.orEmpty(),
        designation = dto.designation?.takeIf { it.isNotEmpty() },
        department = dto.department?.takeIf { it.isNotEmpty() },
        email = dto.email,
        startTime = dto.startTime.orEmpty(),
        avatar = dto.avatar,
        photoUrl = photoUrl(api, deviceId, dto.id, dto.photo),
        activity = dto.activity?.toString(),
        permissions = dto.permissions?.toString() ?: "[]",
        workingHours = dto.workingHours ?: EmployeeEntity.DEFAULT_WORKING_HOURS,
        breakDuration = dto.breakDuration ?: EmployeeEntity.DEFAULT_BREAK_DURATION,
        gender = dto.gender,
        qualification = dto.qualification,
        bloodGroup = dto.bloodGroup,
        maritalStatus = dto.maritalStatus,
        nationality = dto.nationality,
        religion = dto.religion,
        isOwner = dto.isOwner ?: false,
        isDeleted = dto.isDeleted ?: false,
        birthDate = dto.birthDate,
        registeredOn = dto.createdAt,
    )

    fun fromSocket(dto: SocketEmployeeDto, existing: EmployeeEntity?, api: String): EmployeeEntity {
        val base = existing ?: EmployeeEntity(id = dto.id, name = dto.name.orEmpty())
        return base.copy(
            name = dto.name ?: base.name,
            designation = dto.designation?.takeIf { it.isNotEmpty() } ?: base.designation,
            photoUrl = socketPhotoUrl(api, dto.photo),
            isDeleted = false,
        )
    }
}
