package com.workflow.device.data.camera

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import androidx.camera.core.ImageProxy

data class CenterSquare(val left: Int, val top: Int, val side: Int) {
    companion object {
        fun of(width: Int, height: Int): CenterSquare {
            val side = minOf(width, height)
            return CenterSquare((width - side) / 2, (height - side) / 2, side)
        }
    }
}

object SquareFrame {
    const val SIZE = 1080
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG)

    fun from(image: ImageProxy): Bitmap {
        val source = image.toBitmap()
        val square = CenterSquare.of(source.width, source.height)
        val scale = SIZE.toFloat() / square.side
        val matrix = Matrix().apply {
            postTranslate(-(square.left + square.side / 2f), -(square.top + square.side / 2f))
            postRotate(image.imageInfo.rotationDegrees.toFloat())
            postScale(scale, scale)
            postTranslate(SIZE / 2f, SIZE / 2f)
        }
        val output = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
        Canvas(output).drawBitmap(source, matrix, paint)
        source.recycle()
        return output
    }
}
