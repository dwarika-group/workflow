package com.workflow.device.domain.face

import kotlin.math.ln

object ThresholdPolicy {
    const val MIN_THRESHOLD = 0.65
    const val MAX_THRESHOLD = 0.80
    const val MAX_PHOTOS = 100
    const val MIN_MARGIN = 0.10
    const val LEARN_MARGIN = 0.05
    const val MAX_LEARN_THRESHOLD = 0.85

    fun threshold(photos: Int): Double {
        val n = photos.coerceIn(1, MAX_PHOTOS)
        return MIN_THRESHOLD + (MAX_THRESHOLD - MIN_THRESHOLD) * ln(n.toDouble()) / ln(MAX_PHOTOS.toDouble())
    }

    fun learnThreshold(photos: Int): Double = minOf(threshold(photos) + LEARN_MARGIN, MAX_LEARN_THRESHOLD)
}
