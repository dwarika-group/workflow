package workflow.attendance.data.scan

import androidx.camera.core.ImageProxy
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import workflow.attendance.data.camera.SquareFrame
import javax.inject.Inject

class MlKitQrAnalyzerFactory @Inject constructor() : QrAnalyzerFactory {
    override fun create(onDecoded: (String) -> Unit): ClosableAnalyzer = MlKitQrAnalyzer(onDecoded)
}

class MlKitQrAnalyzer(private val onDecoded: (String) -> Unit) : ClosableAnalyzer {
    private val scanner = BarcodeScanning.getClient(
        BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build(),
    )

    override fun analyze(image: ImageProxy) {
        try {
            val square = SquareFrame.from(image)
            val codes = Tasks.await(scanner.process(InputImage.fromBitmap(square, 0)))
            codes.firstOrNull { code -> code.rawValue != null }?.rawValue?.let(onDecoded)
        } catch (_: Exception) {
        } finally {
            image.close()
        }
    }

    override fun close() {
        scanner.close()
    }
}
