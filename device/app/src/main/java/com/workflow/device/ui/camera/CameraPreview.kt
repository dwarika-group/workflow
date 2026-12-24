package com.workflow.device.ui.camera

import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LiveData
import androidx.lifecycle.Observer
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.workflow.device.data.log.AppLog
import com.workflow.device.ui.main.CameraLens
import java.util.concurrent.Executors

@Composable
fun CameraPreview(
    lens: CameraLens,
    attempt: Int,
    analyzer: ImageAnalysis.Analyzer?,
    onStarted: () -> Unit,
    onFailed: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val started = rememberUpdatedState(onStarted)
    val failed = rememberUpdatedState(onFailed)
    val previewView = remember(lens, attempt) {
        PreviewView(context).apply {
            scaleType = PreviewView.ScaleType.FILL_CENTER
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        }
    }

    DisposableEffect(lens, attempt, analyzer, lifecycleOwner) {
        val executor = Executors.newSingleThreadExecutor()
        val future = ProcessCameraProvider.getInstance(context)
        var provider: ProcessCameraProvider? = null
        var state: LiveData<CameraState>? = null
        var disposed = false
        val watcher = Observer<CameraState> { current ->
            AppLog.info("Camera state: ${current.type}${current.error?.let { " error ${it.code} ${it.type}" } ?: ""}")
            if (!disposed && current.error?.type == CameraState.ErrorType.CRITICAL) failed.value()
        }
        future.addListener({
            if (disposed) return@addListener
            try {
                val cameras = future.get().also { provider = it }
                val selector = if (lens == CameraLens.FRONT) {
                    CameraSelector.DEFAULT_FRONT_CAMERA
                } else {
                    CameraSelector.DEFAULT_BACK_CAMERA
                }
                if (!cameras.hasCamera(selector)) {
                    AppLog.warn("No $lens camera on this device")
                    failed.value()
                    return@addListener
                }
                val resolution = ResolutionSelector.Builder()
                    .setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY)
                    .setResolutionStrategy(
                        ResolutionStrategy(FRAME_SIZE, ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER),
                    )
                    .build()
                val preview = Preview.Builder().setResolutionSelector(resolution).build()
                preview.surfaceProvider = previewView.surfaceProvider
                val analysis = analyzer?.let {
                    ImageAnalysis.Builder()
                        .setResolutionSelector(resolution)
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .build()
                        .apply { setAnalyzer(executor, it) }
                }
                cameras.unbindAll()
                val camera = cameras.bindToLifecycle(lifecycleOwner, selector, *listOfNotNull(preview, analysis).toTypedArray())
                val linearZoom = if (lens == CameraLens.BACK) BACK_ZOOM else FRONT_ZOOM
                camera.cameraControl.setLinearZoom(linearZoom).addListener({
                    val zoom = camera.cameraInfo.zoomState.value
                    AppLog.info(
                        "Camera $lens bound (attempt $attempt): preview ${preview.resolutionInfo?.resolution}, " +
                            "analysis ${analysis?.resolutionInfo?.resolution}, linear zoom $linearZoom = " +
                            "${zoom?.zoomRatio}x (range ${zoom?.minZoomRatio}x-${zoom?.maxZoomRatio}x)",
                    )
                }, ContextCompat.getMainExecutor(context))
                state = camera.cameraInfo.cameraState.also { it.observe(lifecycleOwner, watcher) }
                started.value()
            } catch (error: Exception) {
                AppLog.warn("Camera $lens could not start", error)
                failed.value()
            }
        }, ContextCompat.getMainExecutor(context))

        onDispose {
            disposed = true
            state?.removeObserver(watcher)
            provider?.unbindAll()
            executor.shutdown()
        }
    }

    key(previewView) {
        AndroidView(factory = { previewView }, modifier = modifier)
    }
}

private val FRAME_SIZE = Size(1080, 1080)
private const val BACK_ZOOM = 0.75f
private const val FRONT_ZOOM = 0.75f
