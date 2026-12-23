package com.workflow.device.data.face

import com.workflow.device.data.scan.ClosableAnalyzer
import com.workflow.device.domain.face.FaceCrop
import com.workflow.device.domain.face.LightingIssue
import com.workflow.device.domain.face.SetupFrame

interface FaceAnalyzerFactory {
    fun create(enabled: () -> Boolean, setup: () -> Boolean, listener: FaceFrameListener): ClosableAnalyzer
}

interface FaceFrameListener {
    fun onFaceFrame(index: Int, crop: FaceCrop)
    fun onSetupFrame(frame: SetupFrame)
    fun onLighting(issue: LightingIssue?)
    fun onFaceLost()
    fun onFacePresence(present: Boolean)
}
