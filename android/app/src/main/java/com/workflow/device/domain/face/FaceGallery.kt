package com.workflow.device.domain.face

import java.time.Instant

interface FaceGallery {
    suspend fun entries(): List<GalleryEntry>
    suspend fun addLearned(employeeId: String, face: CapturedFace, at: Instant)
}
