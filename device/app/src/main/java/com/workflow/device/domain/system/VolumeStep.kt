package com.workflow.device.domain.system

import kotlin.math.roundToInt

object VolumeStep {
    const val PERCENT = 10

    fun targetPercent(current: Int, raise: Boolean): Int {
        val next = if (raise) (current / PERCENT + 1) * PERCENT else ((current + PERCENT - 1) / PERCENT - 1) * PERCENT
        return next.coerceIn(0, 100)
    }

    fun targetIndex(current: Int, min: Int, max: Int, raise: Boolean): Int {
        if (max <= min) return current
        val percent = ((current - min) * 100.0 / (max - min)).roundToInt()
        val index = min + (targetPercent(percent, raise) * (max - min) / 100.0).roundToInt()
        val moved = when {
            raise && index <= current -> current + 1
            !raise && index >= current -> current - 1
            else -> index
        }
        return moved.coerceIn(min, max)
    }
}
