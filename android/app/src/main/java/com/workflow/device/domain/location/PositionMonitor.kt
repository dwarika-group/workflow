package com.workflow.device.domain.location

import kotlinx.coroutines.flow.StateFlow

interface PositionMonitor {
    val state: StateFlow<PositionState>
    fun start()
}
