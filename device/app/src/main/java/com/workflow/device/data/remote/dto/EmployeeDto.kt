package com.workflow.device.data.remote.dto

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class EmployeePageDto(
    val employees: List<EmployeeDto> = emptyList(),
    val pagination: PaginationDto,
)

@Serializable
data class PaginationDto(
    @SerialName("current_page") val currentPage: Int,
    @SerialName("total_pages") val totalPages: Int,
    @SerialName("has_next") val hasNext: Boolean,
)

@Serializable
data class EmployeeDto(
    val id: String,
    val name: String? = null,
    @SerialName("phone_code") val phoneCode: String? = null,
    val phone: String? = null,
    val designation: String? = null,
    val department: String? = null,
    val email: String? = null,
    @SerialName("start_time") val startTime: String? = null,
    val avatar: String? = null,
    val photo: String? = null,
    val activity: JsonElement? = null,
    val permissions: JsonElement? = null,
    @SerialName("working_hours") val workingHours: Int? = null,
    @SerialName("break_duration") val breakDuration: Int? = null,
    val gender: String? = null,
    val qualification: String? = null,
    @SerialName("blood_group") val bloodGroup: String? = null,
    @SerialName("marital_status") val maritalStatus: String? = null,
    val nationality: String? = null,
    val religion: String? = null,
    @SerialName("is_owner") val isOwner: Boolean? = null,
    @SerialName("is_deleted") val isDeleted: Boolean? = null,
    @SerialName("birth_date") val birthDate: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
data class SocketEmployeeDto(
    val id: String,
    val name: String? = null,
    val designation: String? = null,
    val photo: String? = null,
)

@Serializable
data class SocketEmployeeEventDto(
    val employee: SocketEmployeeDto,
)

@Serializable
data class SocketRemovalDto(
    val id: String,
)
