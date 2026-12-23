package workflow.attendance.data.scan

import android.graphics.Rect
import androidx.annotation.OptIn
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageProxy
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import javax.inject.Inject
import kotlin.math.min

class MlKitQrAnalyzerFactory @Inject constructor() : QrAnalyzerFactory {
    override fun create(onDecoded: (String) -> Unit): ClosableAnalyzer = MlKitQrAnalyzer(onDecoded)
}

class MlKitQrAnalyzer(private val onDecoded: (String) -> Unit) : ClosableAnalyzer {
    private val scanner = BarcodeScanning.getClient(
        BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build(),
    )

    @OptIn(ExperimentalGetImage::class)
    override fun analyze(image: ImageProxy) {
        val media = image.image
        if (media == null) {
            image.close()
            return
        }
        val rotation = image.imageInfo.rotationDegrees
        val upright = rotation % 180 == 0
        val width = if (upright) image.width else image.height
        val height = if (upright) image.height else image.width
        val side = min(width, height)
        val left = (width - side) / 2
        val top = (height - side) / 2
        val visible = Rect(left, top, left + side, top + side)
        try {
            val codes = Tasks.await(scanner.process(InputImage.fromMediaImage(media, rotation)))
            codes.firstOrNull { code -> code.rawValue != null && code.boundingBox?.let(visible::contains) == true }
                ?.rawValue
                ?.let(onDecoded)
        } catch (_: Exception) {
        } finally {
            image.close()
        }
    }

    override fun close() {
        scanner.close()
    }
}
