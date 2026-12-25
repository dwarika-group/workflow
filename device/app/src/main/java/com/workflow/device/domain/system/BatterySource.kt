package com.workflow.device.domain.system

import kotlinx.coroutines.flow.Flow

data class BatteryState(val percent: Int?, val charging: Boolean) {
    val low: Boolean get() = !charging && percent != null && percent < LOW_PERCENT
    val critical: Boolean get() = (percent ?: 0) < CRITICAL_PERCENT

    companion object {
        const val LOW_PERCENT = 25
        const val CRITICAL_PERCENT = 10
    }
}

interface BatterySource {
    val state: Flow<BatteryState>
}
