package com.workflow.device.data.scan

import com.workflow.device.data.log.AppLog
import androidx.camera.core.ImageProxy
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import com.workflow.device.data.camera.SquareFrame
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
        } catch (error: Exception) {
            AppLog.warn("QR frame could not be analysed", error)
        } finally {
            image.close()
        }
    }

    override fun close() {
        scanner.close()
    }
}
