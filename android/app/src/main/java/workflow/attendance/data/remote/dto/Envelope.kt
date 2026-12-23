package workflow.attendance.data.remote.dto

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Envelope<T>(
    val success: Boolean = false,
    val message: String? = null,
    val auth: AuthDto? = null,
    val data: T? = null,
)

@Serializable
data class AuthDto(
    @SerialName("access_token") val accessToken: String,
    @SerialName("refresh_token") val refreshToken: String? = null,
)

@Serializable
data class ErrorDto(
    val message: String? = null,
    val data: ErrorDataDto? = null,
)

@Serializable
data class ErrorDataDto(
    val expired: Boolean = false,
)
