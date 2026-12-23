package workflow.attendance.data.face

import android.graphics.BitmapFactory
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import workflow.attendance.domain.face.CapturedFace
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class FacePhotoProcessor @Inject constructor(
    private val detectors: FaceDetectors,
    private val embedder: FaceEmbedder,
) {
    fun fromPhoto(bytes: ByteArray): CapturedFace? {
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
        val faces = Tasks.await(detectors.still.process(InputImage.fromBitmap(bitmap, 0)))
        val face = faces.maxByOrNull { it.boundingBox.width() * it.boundingBox.height() } ?: return null
        val crop = FaceAligner.align(bitmap, face)
        return CapturedFace(embedder.embed(crop), BitmapFaceCrop(crop))
    }

    fun fromCrop(bytes: ByteArray): FloatArray? {
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
        return embedder.embed(bitmap)
    }
}
