package workflow.attendance.data.face

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceLandmark
import kotlin.math.atan2
import kotlin.math.max

object FaceAligner {
    const val CROP_SIZE = 224
    private const val FACE_MARGIN = 1.2f
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)

    fun align(source: Bitmap, face: Face): Bitmap {
        val box = face.boundingBox
        val left = face.getLandmark(FaceLandmark.LEFT_EYE)?.position
        val right = face.getLandmark(FaceLandmark.RIGHT_EYE)?.position
        val angle = if (left != null && right != null) {
            Math.toDegrees(atan2((right.y - left.y).toDouble(), (right.x - left.x).toDouble())).toFloat()
        } else {
            0f
        }
        val side = max(box.width(), box.height()) * FACE_MARGIN
        val matrix = Matrix().apply {
            postTranslate(-box.exactCenterX(), -box.exactCenterY())
            postRotate(-angle)
            postScale(CROP_SIZE / side, CROP_SIZE / side)
            postTranslate(CROP_SIZE / 2f, CROP_SIZE / 2f)
        }
        val output = Bitmap.createBitmap(CROP_SIZE, CROP_SIZE, Bitmap.Config.ARGB_8888)
        Canvas(output).apply {
            drawColor(Color.BLACK)
            drawBitmap(source, matrix, paint)
        }
        return output
    }

    fun upright(source: Bitmap, rotationDegrees: Int): Bitmap {
        if (rotationDegrees % 360 == 0) return source
        val matrix = Matrix().apply { postRotate(rotationDegrees.toFloat()) }
        return Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
    }
}
