package com.workflow.device.domain.system

import kotlin.math.roundToInt

object VolumeStep {
    const val PERCENT = 10

    fun nearestStep(percent: Double): Int = ((percent / PERCENT).roundToInt() * PERCENT).coerceIn(0, 100)

    fun percent(current: Int, min: Int, max: Int): Int? {
        if (max <= min) return null
        return nearestStep((current - min) * 100.0 / (max - min))
    }

    fun targetPercent(current: Int, raise: Boolean): Int {
        val step = nearestStep(current.toDouble())
        return (if (raise) step + PERCENT else step - PERCENT).coerceIn(0, 100)
    }

    fun targetIndex(current: Int, min: Int, max: Int, raise: Boolean): Int {
        val percent = percent(current, min, max) ?: return current
        val index = min + (targetPercent(percent, raise) * (max - min) / 100.0).roundToInt()
        val moved = when {
            raise && index <= current -> current + 1
            !raise && index >= current -> current - 1
            else -> index
        }
        return moved.coerceIn(min, max)
    }
}
