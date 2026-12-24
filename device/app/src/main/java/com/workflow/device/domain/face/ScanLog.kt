package com.workflow.device.domain.face

data class EmployeeScore(
    val entry: GalleryEntry,
    val photos: List<Double>,
) {
    val confidence: Double get() = photos.max()
}

interface ScanLog {
    fun result(scores: List<FrameScore?>, result: MatchResult)
    fun setup(message: String)

    object None : ScanLog {
        override fun setup(message: String) = Unit
        override fun result(scores: List<FrameScore?>, result: MatchResult) = Unit
    }
}
