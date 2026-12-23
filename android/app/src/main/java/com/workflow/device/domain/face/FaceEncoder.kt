package com.workflow.device.domain.face

interface FaceEncoder {
    fun embed(crop: FaceCrop): FloatArray?
}
