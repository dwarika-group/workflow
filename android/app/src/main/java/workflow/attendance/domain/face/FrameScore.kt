package workflow.attendance.domain.face

data class FrameScore(
    val face: CapturedFace,
    val entry: GalleryEntry,
    val confidence: Double,
)
