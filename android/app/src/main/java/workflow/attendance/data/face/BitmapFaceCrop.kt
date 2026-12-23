package workflow.attendance.data.face

import android.graphics.Bitmap
import workflow.attendance.domain.face.FaceCrop
import java.io.ByteArrayOutputStream

class BitmapFaceCrop(val bitmap: Bitmap) : FaceCrop {
    override fun encode(): ByteArray = ByteArrayOutputStream().use { out ->
        bitmap.compress(Bitmap.CompressFormat.WEBP_LOSSY, WEBP_QUALITY, out)
        out.toByteArray()
    }

    companion object {
        const val WEBP_QUALITY = 90
    }
}
