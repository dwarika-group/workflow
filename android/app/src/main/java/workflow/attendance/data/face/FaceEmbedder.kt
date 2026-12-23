package workflow.attendance.data.face

import android.content.Context
import android.graphics.Bitmap
import dagger.hilt.android.qualifiers.ApplicationContext
import org.tensorflow.lite.Interpreter
import workflow.attendance.data.log.AppLog
import workflow.attendance.domain.face.FaceCrop
import workflow.attendance.domain.face.FaceEncoder
import workflow.attendance.domain.face.ScanPolicy
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ArrayBlockingQueue
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.sqrt

@Singleton
class FaceEmbedder @Inject constructor(
    @ApplicationContext private val context: Context,
) : FaceEncoder {
    private val pool = ArrayBlockingQueue<Interpreter>(POOL_SIZE)

    @Volatile
    private var ready = false

    override fun embed(crop: FaceCrop): FloatArray? {
        val bitmap = (crop as? BitmapFaceCrop)?.bitmap ?: return null
        return runCatching { embed(bitmap) }
            .onFailure { AppLog.warn("Face frame could not be embedded", it) }
            .getOrNull()
    }

    fun embed(face: Bitmap): FloatArray {
        warmUp()
        val interpreter = pool.take()
        try {
            return run(interpreter, face)
        } finally {
            pool.put(interpreter)
        }
    }

    fun warmUp() {
        if (ready) return
        synchronized(this) {
            if (ready) return
            val model = loadModel()
            repeat(POOL_SIZE) { pool.put(Interpreter(model, Interpreter.Options().setNumThreads(THREADS_PER_WORKER))) }
            val sample = pool.peek()!!
            AppLog.info(
                "Face model loaded x$POOL_SIZE: input ${sample.getInputTensor(0).shape().contentToString()}, " +
                    "output ${sample.getOutputTensor(0).shape().contentToString()}",
            )
            ready = true
        }
    }

    private fun run(interpreter: Interpreter, face: Bitmap): FloatArray {
        val inputShape = interpreter.getInputTensor(0).shape()
        val outputShape = interpreter.getOutputTensor(0).shape()
        val (batch, height, width) = Triple(inputShape[0].coerceAtLeast(1), inputShape[1], inputShape[2])
        val scaled = if (face.width == width && face.height == height) face else Bitmap.createScaledBitmap(face, width, height, true)
        val pixels = IntArray(width * height)
        scaled.getPixels(pixels, 0, width, 0, 0, width, height)
        val input = ByteBuffer.allocateDirect(batch * width * height * CHANNELS * Float.SIZE_BYTES).order(ByteOrder.nativeOrder())
        repeat(batch) {
            pixels.forEach { pixel ->
                input.putFloat(((pixel shr 16 and 0xFF) - MEAN) / STD)
                input.putFloat(((pixel shr 8 and 0xFF) - MEAN) / STD)
                input.putFloat(((pixel and 0xFF) - MEAN) / STD)
            }
        }
        input.rewind()
        val output = Array(outputShape[0].coerceAtLeast(1)) { FloatArray(outputShape.last()) }
        interpreter.run(input, output)
        return normalize(output[0])
    }

    private fun loadModel(): ByteBuffer {
        val bytes = context.assets.open(MODEL).use { it.readBytes() }
        return ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.nativeOrder()).put(bytes).also { it.rewind() }
    }

    private fun normalize(values: FloatArray): FloatArray {
        val norm = sqrt(values.fold(0.0) { sum, v -> sum + v * v }).toFloat()
        return if (norm == 0f) values else FloatArray(values.size) { values[it] / norm }
    }

    private companion object {
        const val MODEL = "mobilefacenet.tflite"
        const val CHANNELS = 3
        const val MEAN = 127.5f
        const val STD = 128f
        const val POOL_SIZE = ScanPolicy.WORKERS
        const val THREADS_PER_WORKER = 1
    }
}
