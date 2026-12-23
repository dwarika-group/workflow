package workflow.attendance.data.face

import android.graphics.Bitmap
import android.graphics.Rect

data class LivenessBox(val left: Int, val top: Int, val right: Int, val bottom: Int) {
    companion object {
        fun of(width: Int, height: Int, boxLeft: Int, boxTop: Int, faceWidth: Int, faceHeight: Int, scale: Float): LivenessBox {
            val boxWidth = faceWidth.toFloat()
            val boxHeight = faceHeight.toFloat()
            val fitted = minOf((height - 1) / boxHeight, (width - 1) / boxWidth, scale)
            val newWidth = boxWidth * fitted
            val newHeight = boxHeight * fitted
            val centerX = boxLeft + boxWidth / 2
            val centerY = boxTop + boxHeight / 2
            var left = centerX - newWidth / 2
            var top = centerY - newHeight / 2
            var right = centerX + newWidth / 2
            var bottom = centerY + newHeight / 2
            if (left < 0) {
                right -= left
                left = 0f
            }
            if (top < 0) {
                bottom -= top
                top = 0f
            }
            if (right > width - 1) {
                left -= right - width + 1
                right = width - 1f
            }
            if (bottom > height - 1) {
                top -= bottom - height + 1
                bottom = height - 1f
            }
            return LivenessBox(left.toInt(), top.toInt(), right.toInt(), bottom.toInt())
        }
    }
}

object LivenessCrop {
    const val SIZE = 80
    const val NEAR_SCALE = 2.7f
    const val FAR_SCALE = 4.0f

    fun near(source: Bitmap, box: Rect): Bitmap = crop(source, box, NEAR_SCALE)

    fun far(source: Bitmap, box: Rect): Bitmap = crop(source, box, FAR_SCALE)

    private fun crop(source: Bitmap, box: Rect, scale: Float): Bitmap {
        val area = LivenessBox.of(source.width, source.height, box.left, box.top, box.width(), box.height(), scale)
        val width = (area.right - area.left + 1).coerceIn(1, source.width - area.left)
        val height = (area.bottom - area.top + 1).coerceIn(1, source.height - area.top)
        val region = Bitmap.createBitmap(source, area.left, area.top, width, height)
        val scaled = Bitmap.createScaledBitmap(region, SIZE, SIZE, true)
        if (region !== source && region !== scaled) region.recycle()
        return scaled
    }
}
