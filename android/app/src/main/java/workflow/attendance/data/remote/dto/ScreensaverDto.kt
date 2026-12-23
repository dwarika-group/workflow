package workflow.attendance.data.remote.dto

import kotlinx.serialization.Serializable

@Serializable
data class ScreensaverDto(
    val id: String,
    val name: String,
    val data: String,
)

@Serializable
data class ScreensaverListDto(
    val screensavers: List<ScreensaverDto> = emptyList(),
)

@Serializable
data class SocketScreensaverEventDto(
    val screensaver: ScreensaverDto,
)
