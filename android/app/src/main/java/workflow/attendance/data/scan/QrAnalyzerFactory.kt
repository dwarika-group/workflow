package workflow.attendance.data.scan

import androidx.camera.core.ImageAnalysis

interface QrAnalyzerFactory {
    fun create(onDecoded: (String) -> Unit): ClosableAnalyzer
}

interface ClosableAnalyzer : ImageAnalysis.Analyzer, AutoCloseable
