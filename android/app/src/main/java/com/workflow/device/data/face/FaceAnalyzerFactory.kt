package com.workflow.device.data.face

import com.workflow.device.data.scan.ClosableAnalyzer
import com.workflow.device.domain.face.FaceCrop

interface FaceAnalyzerFactory {
    fun create(enabled: () -> Boolean, listener: FaceFrameListener): ClosableAnalyzer
}

interface FaceFrameListener {
    fun onFaceFrame(index: Int, crop: FaceCrop)
    fun onFaceLost()
    fun onFacePresence(present: Boolean)
}
