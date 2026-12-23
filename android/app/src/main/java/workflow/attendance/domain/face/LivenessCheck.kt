package workflow.attendance.domain.face

interface LivenessCheck {
    fun realScore(crop: FaceCrop): Float?
}
