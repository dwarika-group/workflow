package com.workflow.device.ui.main

import androidx.annotation.DrawableRes
import androidx.camera.core.ImageAnalysis
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Rect
import android.graphics.BlurMaskFilter
import android.graphics.Paint
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.workflow.device.R
import com.workflow.device.domain.face.SetupPolicy
import com.workflow.device.ui.camera.CameraPreview
import com.workflow.device.ui.theme.Black
import com.workflow.device.ui.theme.ClockFont

enum class ViewfinderIcon(@DrawableRes val drawable: Int) {
    VERIFIED(R.drawable.ic_verified),
    HAND(R.drawable.ic_hand),
    FACE_OFF(R.drawable.ic_face_off),
    GPS(R.drawable.ic_gps_searching),
    CAMERA_OFF(R.drawable.ic_camera_off),
}

data class GlowLayer(val width: Float, val blur: Float, val alpha: Float)

object ViewfinderDefaults {
    const val SIZE_FRACTION = 0.62f
    val CornerRadius = 48.dp
    const val CLOCK_STROKE_FRACTION = 31f / 288f
    const val ICON_FRACTION = 0.42f
    const val BACKDROP_ALPHA = 0.78f
    const val FADE_MILLIS = 300
    const val TRACK_ALPHA = 0.22f
    const val CLOCK_FRACTION = 0.34f
    const val DATE_FRACTION = 0.052f
    val GlowLayers = listOf(
        GlowLayer(width = 1f, blur = 0.04f, alpha = 0.8f),
        GlowLayer(width = 3f, blur = 0.14f, alpha = 0.5f),
        GlowLayer(width = 6f, blur = 0.36f, alpha = 0.35f),
    )
}

@Composable
fun Viewfinder(
    side: Dp,
    tone: Tone,
    cameraOn: Boolean,
    lens: CameraLens,
    attempt: Int,
    analyzer: ImageAnalysis.Analyzer?,
    icon: ViewfinderIcon?,
    clock: String?,
    onCameraStarted: () -> Unit,
    onCameraFailed: () -> Unit,
    modifier: Modifier = Modifier,
    date: String? = null,
    deviceName: String? = null,
    progress: Float? = null,
) {
    val border by animateColorAsState(tone.color(), tween(ViewfinderDefaults.FADE_MILLIS), label = "viewfinder-ring")
    val ringWidth = side * ViewfinderDefaults.CLOCK_FRACTION * ViewfinderDefaults.CLOCK_STROKE_FRACTION
    val inner = ViewfinderDefaults.CornerRadius - ringWidth * 2
    val window = remember(inner) { SquircleShape(inner) }
    val filled = remember { Animatable(0f) }
    LaunchedEffect(progress) {
        val target = progress?.coerceIn(0f, 1f) ?: 0f
        if (progress == null || target < filled.value) {
            filled.snapTo(target)
        } else {
            filled.animateTo(target, tween(PROGRESS_STEP_MILLIS, easing = LinearEasing))
        }
    }
    val glowPaint = remember { Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE } }
    Box(
        modifier = modifier
            .size(side)
            .drawBehind {
                val ring = ringWidth.toPx()
                val edge = squirclePath(
                    Rect(ring / 2, ring / 2, size.width - ring / 2, size.height - ring / 2),
                    ViewfinderDefaults.CornerRadius.toPx() - ring / 2,
                )
                val glow = edge.asAndroidPath()
                ViewfinderDefaults.GlowLayers.forEach { layer ->
                    glowPaint.strokeWidth = ring * layer.width
                    glowPaint.color = border.copy(alpha = layer.alpha).toArgb()
                    glowPaint.maskFilter = BlurMaskFilter(size.minDimension * layer.blur, BlurMaskFilter.Blur.NORMAL)
                    drawIntoCanvas { it.nativeCanvas.drawPath(glow, glowPaint) }
                }
                if (progress == null) {
                    drawPath(edge, border, style = Stroke(width = ring))
                } else {
                    drawPath(edge, border.copy(alpha = ViewfinderDefaults.TRACK_ALPHA), style = Stroke(width = ring))
                    val measure = PathMeasure().apply { setPath(edge, false) }
                    val done = Path()
                    measure.getSegment(0f, measure.length * filled.value, done, true)
                    drawPath(done, border, style = Stroke(width = ring, cap = StrokeCap.Round))
                }
            }
            .padding(ringWidth * 2)
            .clip(window)
            .background(Black),
    ) {
        if (cameraOn) {
            CameraPreview(
                lens = lens,
                attempt = attempt,
                analyzer = analyzer,
                onStarted = onCameraStarted,
                onFailed = onCameraFailed,
                modifier = Modifier.fillMaxSize(),
            )
        }
        val shows = icon != null || clock != null
        var shownIcon by remember { mutableStateOf(icon) }
        var shownClock by remember { mutableStateOf(clock) }
        var shownDate by remember { mutableStateOf(date) }
        var shownName by remember { mutableStateOf(deviceName) }
        if (shows) {
            shownIcon = icon
            shownClock = clock
            shownDate = date
            shownName = deviceName
        }
        val fade = tween<Float>(ViewfinderDefaults.FADE_MILLIS)
        AnimatedVisibility(
            visible = shows,
            modifier = Modifier.fillMaxSize(),
            enter = fadeIn(fade),
            exit = fadeOut(fade),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Black.copy(alpha = ViewfinderDefaults.BACKDROP_ALPHA)),
                contentAlignment = Alignment.Center,
            ) {
                AnimatedContent(
                    targetState = shownIcon,
                    modifier = Modifier.fillMaxSize(),
                    transitionSpec = {
                        val fadeOutMillis = ViewfinderDefaults.FADE_MILLIS
                        (fadeIn(tween(fadeOutMillis, delayMillis = fadeOutMillis)) togetherWith fadeOut(tween(fadeOutMillis)))
                            .using(null)
                    },
                    contentAlignment = Alignment.Center,
                    label = "viewfinder-widget",
                ) { mark ->
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        if (mark != null) {
                            val pop = remember(mark) { Animatable(POP_FROM) }
                            LaunchedEffect(mark) {
                                pop.animateTo(1f, spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMediumLow))
                            }
                            Icon(
                                painter = painterResource(mark.drawable),
                                contentDescription = null,
                                tint = border,
                                modifier = Modifier
                                    .size(side * ViewfinderDefaults.ICON_FRACTION)
                                    .graphicsLayer {
                                        scaleX = pop.value
                                        scaleY = pop.value
                                    },
                            )
                        } else {
                            ClockFace(side = side, time = shownClock.orEmpty(), date = shownDate, deviceName = shownName, color = border)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ClockFace(side: Dp, time: String, date: String?, deviceName: String?, color: Color) {
    val density = LocalDensity.current
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(
            text = time,
            color = color,
            fontSize = with(density) { (side * ViewfinderDefaults.CLOCK_FRACTION).toSp() },
            fontFamily = ClockFont,
            letterSpacing = 2.sp,
            maxLines = 1,
            softWrap = false,
        )
        listOfNotNull(date, deviceName?.let(::shortName)).filter { it.isNotBlank() }.forEach { line ->
            Text(
                text = line.uppercase(),
                color = color.copy(alpha = DATE_ALPHA),
                fontSize = with(density) { (side * ViewfinderDefaults.DATE_FRACTION).toSp() },
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 2.sp,
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}

private fun shortName(name: String): String {
    val trimmed = name.trim()
    return if (trimmed.length > NAME_MAX_CHARS) trimmed.take(NAME_MAX_CHARS).trimEnd() + "…" else trimmed
}

private const val POP_FROM = 0.6f
private const val DATE_ALPHA = 0.6f
private const val NAME_MAX_CHARS = 20
private val PROGRESS_STEP_MILLIS = (SetupPolicy.CAPTURE_MILLIS / MainViewModel.CAPTURE_TICKS).toInt()
