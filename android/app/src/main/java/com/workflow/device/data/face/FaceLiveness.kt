package com.workflow.device.data.face

import android.content.Context
import android.graphics.Bitmap
import dagger.hilt.android.qualifiers.ApplicationContext
import org.tensorflow.lite.Interpreter
import com.workflow.device.data.log.AppLog
import com.workflow.device.domain.face.FaceCrop
import com.workflow.device.domain.face.LivenessCheck
import com.workflow.device.domain.face.ScanPolicy
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ArrayBlockingQueue
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class FaceLiveness @Inject constructor(
    @ApplicationContext private val context: Context,
) : LivenessCheck {
    private val pool = ArrayBlockingQueue<Interpreter>(POOL_SIZE)

    @Volatile
    private var ready = false

    @Volatile
    private var nearInput = 0

    override fun realScore(crop: FaceCrop): Float? {
        val face = crop as? BitmapFaceCrop ?: return null
        val near = face.near ?: return null
        val far = face.far ?: return null
        return runCatching { score(near, far) }
            .onFailure { AppLog.warn("Face liveness could not be checked", it) }
            .getOrNull()
    }

    fun warmUp() {
        if (ready) return
        synchronized(this) {
            if (ready) return
            val model = loadModel()
            repeat(POOL_SIZE) { pool.put(Interpreter(model, Interpreter.Options().setNumThreads(THREADS_PER_WORKER))) }
            val sample = pool.peek()!!
            nearInput = if (sample.getInputTensor(1).name().contains(NEAR)) 1 else 0
            AppLog.info(
                "Liveness model loaded x$POOL_SIZE: input ${sample.getInputTensor(0).shape().contentToString()}, " +
                    "output ${sample.getOutputTensor(0).shape().contentToString()}",
            )
            ready = true
        }
    }

    private fun score(near: Bitmap, far: Bitmap): Float {
        warmUp()
        val interpreter = pool.take()
        try {
            val inputs = arrayOfNulls<Any>(2)
            inputs[nearInput] = pixels(near)
            inputs[1 - nearInput] = pixels(far)
            val output = Array(1) { FloatArray(CLASSES) }
            interpreter.runForMultipleInputsOutputs(inputs, mapOf(0 to output))
            return output[0][REAL]
        } finally {
            pool.put(interpreter)
        }
    }

    private fun pixels(bitmap: Bitmap): ByteBuffer {
        val scaled = if (bitmap.width == LivenessCrop.SIZE && bitmap.height == LivenessCrop.SIZE) {
            bitmap
        } else {
            Bitmap.createScaledBitmap(bitmap, LivenessCrop.SIZE, LivenessCrop.SIZE, true)
        }
        val values = IntArray(LivenessCrop.SIZE * LivenessCrop.SIZE)
        scaled.getPixels(values, 0, LivenessCrop.SIZE, 0, 0, LivenessCrop.SIZE, LivenessCrop.SIZE)
        val buffer = ByteBuffer.allocateDirect(values.size * CHANNELS * Float.SIZE_BYTES).order(ByteOrder.nativeOrder())
        values.forEach { pixel ->
            buffer.putFloat((pixel and 0xFF).toFloat())
            buffer.putFloat((pixel shr 8 and 0xFF).toFloat())
            buffer.putFloat((pixel shr 16 and 0xFF).toFloat())
        }
        buffer.rewind()
        return buffer
    }

    private fun loadModel(): ByteBuffer {
        val bytes = context.assets.open(MODEL).use { it.readBytes() }
        return ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.nativeOrder()).put(bytes).also { it.rewind() }
    }

    private companion object {
        const val MODEL = "antispoof.tflite"
        const val NEAR = "near"
        const val CHANNELS = 3
        const val CLASSES = 3
        const val REAL = 1
        const val POOL_SIZE = ScanPolicy.WORKERS
        const val THREADS_PER_WORKER = 1
    }
}
