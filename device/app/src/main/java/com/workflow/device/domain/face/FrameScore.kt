package com.workflow.device.domain.face

data class FrameScore(
    val face: CapturedFace,
    val entry: GalleryEntry,
    val confidence: Double,
    val runnerUp: Double? = null,
)
