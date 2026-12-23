package workflow.attendance.data.face

import android.os.SystemClock
import androidx.camera.core.ImageProxy
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceDetector
import workflow.attendance.data.camera.SquareFrame
import workflow.attendance.data.log.AppLog
import workflow.attendance.data.scan.ClosableAnalyzer
import workflow.attendance.domain.face.ScanPolicy
import javax.inject.Inject
import kotlin.math.abs

class MlKitFaceAnalyzerFactory @Inject constructor(
    private val detectors: FaceDetectors,
) : FaceAnalyzerFactory {
    override fun create(enabled: () -> Boolean, listener: FaceFrameListener): ClosableAnalyzer =
        FaceScanAnalyzer(detectors.live(), enabled, listener)
}

class FaceScanAnalyzer(
    private val detector: FaceDetector,
    private val enabled: () -> Boolean,
    private val listener: FaceFrameListener,
) : ClosableAnalyzer {
    private var captured = 0
    private var lastFrameAt = 0L
    private var present = false

    override fun analyze(image: ImageProxy) {
        try {
            val square = SquareFrame.from(image)
            val faces = Tasks.await(detector.process(InputImage.fromBitmap(square, 0)))
            report(faces.isNotEmpty())
            if (!enabled()) {
                captured = 0
                return
            }
            val face = faces.singleOrNull()?.takeIf { isClearlyInside(it) }
            if (face == null) {
                lose()
                return
            }
            val now = SystemClock.elapsedRealtime()
            if (captured > 0 && now - lastFrameAt < FRAME_INTERVAL_MS) return
            val crop = FaceAligner.align(square, face)
            lastFrameAt = now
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

    private fun isClearlyInside(face: Face): Boolean {
        val side = SquareFrame.SIZE
        val box = face.boundingBox
        if (box.left < 0 || box.top < 0 || box.right > side || box.bottom > side) return false
        if (box.width() < side * MIN_FACE_FRACTION) return false
        return abs(face.headEulerAngleY) <= MAX_HEAD_ANGLE && abs(face.headEulerAngleZ) <= MAX_HEAD_ANGLE
    }

    companion object {
        const val FRAMES_PER_SCAN = ScanPolicy.FRAMES
        const val FRAME_INTERVAL_MS = 200L
        const val MIN_FACE_FRACTION = 0.3f
        const val MAX_HEAD_ANGLE = 20f
    }
}
