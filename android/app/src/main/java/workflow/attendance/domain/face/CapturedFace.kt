package workflow.attendance.domain.face

class CapturedFace(
    val embedding: FloatArray,
    val crop: FaceCrop,
)
