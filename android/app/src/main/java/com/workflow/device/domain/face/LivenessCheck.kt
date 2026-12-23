package com.workflow.device.domain.face

interface LivenessCheck {
    fun realScore(crop: FaceCrop): Float?
}
