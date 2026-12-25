package com.workflow.device.data.remote.dto

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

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
    val designation: String? = null,
    val photo: String? = null,
    val gender: String? = null,
    @SerialName("birth_date") val birthDate: String? = null,
    @SerialName("deleted_at") val deletedAt: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("updated_at") val updatedAt: String? = null,
)

@Serializable
data class SocketEmployeeDto(
    val id: String,
    val name: String? = null,
    val designation: String? = null,
    val gender: String? = null,
    @SerialName("birth_date") val birthDate: String? = null,
    val photo: String? = null,
    @SerialName("deleted_at") val deletedAt: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("updated_at") val updatedAt: String? = null,
)

@Serializable
data class SocketEmployeeEventDto(
    val employee: SocketEmployeeDto,
)

@Serializable
data class SocketRemovalDto(
    val id: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)
