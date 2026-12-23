package workflow.attendance.data.face

import android.graphics.Bitmap
import workflow.attendance.domain.face.FaceCrop

class BitmapFaceCrop(
    val bitmap: Bitmap,
    val near: Bitmap? = null,
    val far: Bitmap? = null,
) : FaceCrop
