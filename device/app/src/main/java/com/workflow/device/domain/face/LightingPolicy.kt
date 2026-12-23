package com.workflow.device.domain.face

enum class LightingIssue {
    LIGHT_INTO_CAMERA,
    BACKLIGHT,
    TOO_DARK,
    GLARE,
    UNEVEN,
    BLUR,
}

data class LightingStats(
    val backgroundClipped: Double,
    val backgroundMean: Double,
    val faceMean: Double,
    val faceClipped: Double,
    val halfDifference: Double,
    val sharpness: Double,
)

object LightingPolicy {
    const val MAX_BACKGROUND_CLIPPED = 0.20
    const val MIN_BACKLIT_BACKGROUND = 170.0
    const val MIN_FACE_TO_BACKGROUND = 0.45
    const val MIN_FACE_MEAN = 40.0
    const val MAX_FACE_CLIPPED = 0.15
    const val MAX_HALF_DIFFERENCE = 0.50
    const val MIN_SHARPNESS = 15.0
    const val SHOW_AFTER_MILLIS = 1_000L
    const val HIDE_AFTER_MILLIS = 1_000L

    fun issue(stats: LightingStats): LightingIssue? = when {
        stats.backgroundClipped > MAX_BACKGROUND_CLIPPED -> LightingIssue.LIGHT_INTO_CAMERA
        stats.backgroundMean >= MIN_BACKLIT_BACKGROUND &&
            stats.faceMean < stats.backgroundMean * MIN_FACE_TO_BACKGROUND -> LightingIssue.BACKLIGHT
        stats.faceMean < MIN_FACE_MEAN -> LightingIssue.TOO_DARK
        stats.faceClipped > MAX_FACE_CLIPPED -> LightingIssue.GLARE
        stats.halfDifference > MAX_HALF_DIFFERENCE -> LightingIssue.UNEVEN
        stats.sharpness < MIN_SHARPNESS -> LightingIssue.BLUR
        else -> null
    }
}

class LightingDebouncer {
    private var candidate: LightingIssue? = null
    private var candidateSince = 0L
    private var clearSince: Long? = null
    var shown: LightingIssue? = null
        private set

    fun onFrame(issue: LightingIssue?, now: Long): LightingIssue? {
        if (issue == null) {
            candidate = null
            val since = clearSince ?: now.also { clearSince = it }
            if (shown != null && now - since >= LightingPolicy.HIDE_AFTER_MILLIS) shown = null
            return shown
        }
        clearSince = null
        if (issue != candidate) {
            candidate = issue
            candidateSince = now
        }
        if (now - candidateSince >= LightingPolicy.SHOW_AFTER_MILLIS) shown = issue
        return shown
    }

    fun reset() {
        candidate = null
        clearSince = null
        shown = null
    }
}
