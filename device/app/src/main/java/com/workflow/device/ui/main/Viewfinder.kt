package com.workflow.device.ui.main

import androidx.annotation.DrawableRes
import androidx.camera.core.ImageAnalysis
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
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
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.workflow.device.domain.face.SetupPolicy
import com.workflow.device.R
import com.workflow.device.ui.camera.CameraPreview
import com.workflow.device.ui.theme.Black
import com.workflow.device.ui.theme.ClockFont

enum class ViewfinderIcon(@DrawableRes val drawable: Int) {
    VERIFIED(R.drawable.ic_verified),
    HAND(R.drawable.ic_hand),
    FACE_OFF(R.drawable.ic_face_off),
}

object ViewfinderDefaults {
    const val SIZE_FRACTION = 0.5f
    const val CLOCK_STROKE_FRACTION = 31f / 288f
    val CornerRadius = 28.dp
    const val ICON_FRACTION = 0.45f
    const val BACKDROP_ALPHA = 0.75f
    const val FADE_MILLIS = 300
    const val TRACK_ALPHA = 0.3f
    const val CLOCK_FRACTION = 0.4f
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
    progress: Float? = null,
) {
    val border = tone.color()
    val borderWidth = side * ViewfinderDefaults.CLOCK_FRACTION * ViewfinderDefaults.CLOCK_STROKE_FRACTION
    val window = remember { SquircleShape(ViewfinderDefaults.CornerRadius) }
    val filled = remember { Animatable(0f) }
    LaunchedEffect(progress) {
        val target = progress?.coerceIn(0f, 1f) ?: 0f
        if (progress == null || target < filled.value) {
            filled.snapTo(target)
        } else {
            filled.animateTo(target, tween(PROGRESS_STEP_MILLIS, easing = LinearEasing))
        }
    }
    Box(
        modifier = modifier
            .size(side)
            .drawBehind {
                val width = borderWidth.toPx()
                val edge = squirclePath(
                    Rect(width, width, size.width - width, size.height - width),
                    ViewfinderDefaults.CornerRadius.toPx(),
                )
                clipPath(edge, ClipOp.Difference) {
                    if (progress == null) {
                        drawPath(edge, border, style = Stroke(width = width * 2))
                    } else {
                        drawPath(edge, border.copy(alpha = ViewfinderDefaults.TRACK_ALPHA), style = Stroke(width = width * 2))
                        val measure = PathMeasure().apply { setPath(edge, false) }
                        val done = Path()
                        measure.getSegment(0f, measure.length * filled.value, done, true)
                        drawPath(done, border, style = Stroke(width = width * 2))
                    }
                }
            }
            .padding(borderWidth)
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
        var shownTint by remember { mutableStateOf(border) }
        if (shows) {
            shownIcon = icon
            shownClock = clock
            shownTint = border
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
                Crossfade(targetState = shownIcon, animationSpec = fade, label = "viewfinder-widget") { mark ->
                    if (mark != null) {
                        Icon(
                            painter = painterResource(mark.drawable),
                            contentDescription = null,
                            tint = shownTint,
                            modifier = Modifier.size(side * ViewfinderDefaults.ICON_FRACTION),
                        )
                    } else {
                        Text(
                            text = shownClock.orEmpty(),
                            color = shownTint,
                            fontSize = with(LocalDensity.current) { (side * ViewfinderDefaults.CLOCK_FRACTION).toSp() },
                            fontFamily = ClockFont,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
            }
        }
    }
}

private val PROGRESS_STEP_MILLIS = (SetupPolicy.CAPTURE_MILLIS / MainViewModel.CAPTURE_TICKS).toInt()
