package com.workflow.device.domain.screensaver

import kotlinx.coroutines.flow.Flow

interface ScreensaverSource {
    val videos: Flow<List<String>>
}
