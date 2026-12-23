package workflow.attendance.domain.face

interface FaceEncoder {
    fun embed(crop: FaceCrop): FloatArray?
}
