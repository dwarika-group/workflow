package workflow.attendance.data.face

import workflow.attendance.data.scan.ClosableAnalyzer
import workflow.attendance.domain.face.FaceCrop

interface FaceAnalyzerFactory {
    fun create(enabled: () -> Boolean, listener: FaceFrameListener): ClosableAnalyzer
}

interface FaceFrameListener {
    fun onFaceFrame(index: Int, crop: FaceCrop)
    fun onFaceLost()
    fun onFacePresence(present: Boolean)
}
