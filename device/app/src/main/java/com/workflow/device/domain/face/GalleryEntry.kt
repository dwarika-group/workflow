package com.workflow.device.domain.face

class GalleryEntry(
    val employeeId: String,
    val employeeName: String,
    val embeddings: List<FloatArray>,
    val birthDate: String? = null,
    val gender: String? = null,
    val designation: String? = null,
    val setup: Boolean = true,
)
