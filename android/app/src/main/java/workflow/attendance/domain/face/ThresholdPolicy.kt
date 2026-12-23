package workflow.attendance.domain.face

object ThresholdPolicy {
    const val MIN_THRESHOLD = 0.50
    const val MAX_THRESHOLD = 0.75
    const val MAX_PHOTOS = 100

    fun threshold(photos: Int): Double {
        val n = photos.coerceIn(1, MAX_PHOTOS)
        return MIN_THRESHOLD + (MAX_THRESHOLD - MIN_THRESHOLD) * (n - 1) / (MAX_PHOTOS - 1)
    }
}
