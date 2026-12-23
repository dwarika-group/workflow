package com.workflow.device.data.face

import android.graphics.Bitmap
import android.graphics.Rect
import com.workflow.device.domain.face.LightingStats
import kotlin.math.abs
import kotlin.math.max

object LightingMeter {
    private const val SAMPLE = 135
    private const val SHARP_SIZE = 112
    private const val CLIPPED_BACKGROUND = 250
    private const val CLIPPED_FACE = 245

    fun measure(square: Bitmap, box: Rect, aligned: Bitmap): LightingStats {
        val small = Bitmap.createScaledBitmap(square, SAMPLE, SAMPLE, true)
        val pixels = IntArray(SAMPLE * SAMPLE)
        small.getPixels(pixels, 0, SAMPLE, 0, 0, SAMPLE, SAMPLE)
        if (small !== square) small.recycle()
        val scale = SAMPLE.toFloat() / square.width
        val left = (box.left * scale).toInt().coerceIn(0, SAMPLE - 1)
        val top = (box.top * scale).toInt().coerceIn(0, SAMPLE - 1)
        val right = (box.right * scale).toInt().coerceIn(left + 1, SAMPLE)
        val bottom = (box.bottom * scale).toInt().coerceIn(top + 1, SAMPLE)
        val middle = (left + right) / 2
        var faceSum = 0.0
        var faceCount = 0
        var faceClipped = 0
        var leftSum = 0.0
        var leftCount = 0
        var rightSum = 0.0
        var rightCount = 0
        var backgroundSum = 0.0
        var backgroundCount = 0
        var backgroundClipped = 0
        for (y in 0 until SAMPLE) {
            for (x in 0 until SAMPLE) {
                val luma = luminance(pixels[y * SAMPLE + x])
                if (x in left until right && y in top until bottom) {
                    faceSum += luma
                    faceCount++
                    if (luma >= CLIPPED_FACE) faceClipped++
                    if (x < middle) {
                        leftSum += luma
                        leftCount++
                    } else {
                        rightSum += luma
                        rightCount++
                    }
                } else {
                    backgroundSum += luma
                    backgroundCount++
                    if (luma >= CLIPPED_BACKGROUND) backgroundClipped++
                }
            }
        }
        val leftMean = leftSum / max(leftCount, 1)
        val rightMean = rightSum / max(rightCount, 1)
        return LightingStats(
            backgroundClipped = backgroundClipped.toDouble() / max(backgroundCount, 1),
            backgroundMean = backgroundSum / max(backgroundCount, 1),
            faceMean = faceSum / max(faceCount, 1),
            faceClipped = faceClipped.toDouble() / max(faceCount, 1),
            halfDifference = abs(leftMean - rightMean) / max(max(leftMean, rightMean), 1.0),
            sharpness = sharpness(aligned),
        )
    }

    private fun sharpness(aligned: Bitmap): Double {
        val small = Bitmap.createScaledBitmap(aligned, SHARP_SIZE, SHARP_SIZE, true)
        val pixels = IntArray(SHARP_SIZE * SHARP_SIZE)
        small.getPixels(pixels, 0, SHARP_SIZE, 0, 0, SHARP_SIZE, SHARP_SIZE)
        if (small !== aligned) small.recycle()
        val gray = DoubleArray(pixels.size) { luminance(pixels[it]) }
        var sum = 0.0
        var squares = 0.0
        var count = 0
        for (y in 1 until SHARP_SIZE - 1) {
            for (x in 1 until SHARP_SIZE - 1) {
                val i = y * SHARP_SIZE + x
                val laplacian = gray[i - 1] + gray[i + 1] + gray[i - SHARP_SIZE] + gray[i + SHARP_SIZE] - 4 * gray[i]
                sum += laplacian
                squares += laplacian * laplacian
                count++
            }
        }
        val mean = sum / count
        return squares / count - mean * mean
    }

    private fun luminance(color: Int): Double {
        val red = (color shr 16) and 0xFF
        val green = (color shr 8) and 0xFF
        val blue = color and 0xFF
        return 0.299 * red + 0.587 * green + 0.114 * blue
    }
}
