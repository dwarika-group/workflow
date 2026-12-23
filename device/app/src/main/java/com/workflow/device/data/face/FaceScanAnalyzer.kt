package com.workflow.device.data.face

import android.os.SystemClock
import androidx.camera.core.ImageProxy
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceDetector
import com.workflow.device.data.camera.SquareFrame
import com.workflow.device.data.log.AppLog
import com.workflow.device.data.scan.ClosableAnalyzer
import com.workflow.device.domain.face.LightingPolicy
import com.workflow.device.domain.face.ScanPolicy
import com.workflow.device.domain.face.SetupFrame
import com.workflow.device.domain.face.SetupPolicy
import java.util.Locale
import javax.inject.Inject
import kotlin.math.abs

class MlKitFaceAnalyzerFactory @Inject constructor(
    private val detectors: FaceDetectors,
) : FaceAnalyzerFactory {
    override fun create(enabled: () -> Boolean, setup: () -> Boolean, listener: FaceFrameListener): ClosableAnalyzer =
        FaceScanAnalyzer(detectors.live(), enabled, setup, listener)
}

class FaceScanAnalyzer(
    private val detector: FaceDetector,
    private val enabled: () -> Boolean,
    private val setup: () -> Boolean,
    private val listener: FaceFrameListener,
) : ClosableAnalyzer {
    private var captured = 0
    private var lastFrameAt = 0L
    private var present = false
    private var skipped: String? = null

    override fun analyze(image: ImageProxy) {
        try {
            val square = SquareFrame.from(image)
            val faces = Tasks.await(detector.process(InputImage.fromBitmap(square, 0)))
            report(faces.isNotEmpty())
            val setting = setup()
            if (!enabled() && !setting) {
                captured = 0
                listener.onLighting(null)
                return
            }
            val maxAngle = if (setting) SetupPolicy.MAX_HEAD_ANGLE else MAX_HEAD_ANGLE
            val face = faces.singleOrNull()?.takeIf { isClearlyInside(it, maxAngle) }
            if (face == null) {
                skip(skipReason(faces, square.width))
                lose()
                return
            }
            skip(null)
            val now = SystemClock.elapsedRealtime()
            if (!setting && captured > 0 && now - lastFrameAt < FRAME_INTERVAL_MS) return
            val crop = FaceAligner.align(square, face)
            val stats = LightingMeter.measure(square, face.boundingBox, crop)
            val issue = LightingPolicy.issue(stats)
            AppLog.info(
                String.format(
                    Locale.US,
                    "Light: background clipped %.3f, background %.0f, face %.0f, face clipped %.3f, sides %.2f, sharpness %.1f -> %s",
                    stats.backgroundClipped,
                    stats.backgroundMean,
                    stats.faceMean,
                    stats.faceClipped,
                    stats.halfDifference,
                    stats.sharpness,
                    issue ?: "ok",
                ),
            )
            listener.onLighting(issue)
            if (issue != null) {
                lose()
                return
            }
            if (setting) {
                listener.onSetupFrame(
                    SetupFrame(
                        BitmapFaceCrop(crop, LivenessCrop.near(square, face.boundingBox), LivenessCrop.far(square, face.boundingBox)),
                        face.headEulerAngleY,
                        face.headEulerAngleX,
                        stats.sharpness * (1 - stats.faceClipped) * face.boundingBox.width() / square.width,
                    ),
                )
                return
            }
            lastFrameAt = now
            AppLog.info("Face frame ${captured + 1} of $FRAMES_PER_SCAN captured, face ${face.boundingBox.width()} px, yaw ${face.headEulerAngleY.toInt()}, roll ${face.headEulerAngleZ.toInt()}")
            listener.onFaceFrame(
                captured,
                BitmapFaceCrop(crop, LivenessCrop.near(square, face.boundingBox), LivenessCrop.far(square, face.boundingBox)),
            )
            captured = (captured + 1) % FRAMES_PER_SCAN
        } catch (error: Exception) {
            lose()
            AppLog.warn("Face frame could not be analysed", error)
        } finally {
            image.close()
        }
    }

    private fun skip(reason: String?) {
        if (reason == skipped) return
        skipped = reason
        if (reason != null) AppLog.info("Face ignored: $reason")
    }

    private fun skipReason(faces: List<Face>, side: Int): String? {
        if (faces.isEmpty()) return null
        if (faces.size > 1) return "${faces.size} faces in view"
        val face = faces.single()
        val box = face.boundingBox
        return when {
            box.left < 0 || box.top < 0 || box.right > side || box.bottom > side -> "face is cut off by the frame edge"
            box.width() < side * MIN_FACE_FRACTION -> "face is too far (${box.width()} px)"
            else -> "head is turned (yaw ${face.headEulerAngleY.toInt()}, roll ${face.headEulerAngleZ.toInt()})"
        }
    }

    private fun report(detected: Boolean) {
        if (detected == present) return
        present = detected
        listener.onFacePresence(detected)
    }

    private fun lose() {
        if (captured == 0) return
        captured = 0
        listener.onFaceLost()
    }

    override fun close() {
        detector.close()
    }

    private fun isClearlyInside(face: Face, maxAngle: Float): Boolean {
        val side = SquareFrame.SIZE
        val box = face.boundingBox
        if (box.left < 0 || box.top < 0 || box.right > side || box.bottom > side) return false
        if (box.width() < side * MIN_FACE_FRACTION) return false
        if (maxAngle > MAX_HEAD_ANGLE && abs(face.headEulerAngleX) > maxAngle) return false
        return abs(face.headEulerAngleY) <= maxAngle && abs(face.headEulerAngleZ) <= MAX_HEAD_ANGLE
    }

    companion object {
        const val FRAMES_PER_SCAN = ScanPolicy.FRAMES
        const val FRAME_INTERVAL_MS = 250L
        const val MIN_FACE_FRACTION = 0.3f
        const val MAX_HEAD_ANGLE = 20f
    }
}
