package com.workflow.device.data.face

import android.graphics.Bitmap
import com.workflow.device.domain.face.FaceCrop

class BitmapFaceCrop(
    val bitmap: Bitmap,
    val near: Bitmap? = null,
    val far: Bitmap? = null,
) : FaceCrop
