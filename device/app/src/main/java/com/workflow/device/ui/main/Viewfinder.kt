package com.workflow.device.ui.main

import androidx.annotation.DrawableRes
import androidx.camera.core.ImageAnalysis
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Brush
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
import com.workflow.device.ui.theme.Ink
import com.workflow.device.ui.theme.InkMuted

enum class ViewfinderIcon(@DrawableRes val drawable: Int) {
    VERIFIED(R.drawable.ic_verified),
    HAND(R.drawable.ic_hand),
    FACE_OFF(R.drawable.ic_face_off),
}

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
    const val GLOW_ALPHA = 0.5f
    const val GLOW_REACH = 1.05f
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
    Box(
        modifier = modifier
            .size(side)
            .drawBehind {
                val ring = ringWidth.toPx()
                val reach = size.minDimension * ViewfinderDefaults.GLOW_REACH
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(border.copy(alpha = ViewfinderDefaults.GLOW_ALPHA), Color.Transparent),
                        center = Offset(size.width / 2, size.height / 2),
                        radius = reach,
                    ),
                    radius = reach,
                )
                val edge = squirclePath(
                    Rect(ring / 2, ring / 2, size.width - ring / 2, size.height - ring / 2),
                    ViewfinderDefaults.CornerRadius.toPx() - ring / 2,
                )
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
        if (shows) {
            shownIcon = icon
            shownClock = clock
            shownDate = date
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
                        ClockFace(side = side, time = shownClock.orEmpty(), date = shownDate)
                    }
                }
            }
        }
    }
}

@Composable
private fun ClockFace(side: Dp, time: String, date: String?) {
    val density = LocalDensity.current
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(
            text = time,
            color = Ink,
            fontSize = with(density) { (side * ViewfinderDefaults.CLOCK_FRACTION).toSp() },
            fontFamily = ClockFont,
            letterSpacing = 2.sp,
            maxLines = 1,
            softWrap = false,
        )
        if (!date.isNullOrEmpty()) {
            Text(
                text = date.uppercase(),
                color = InkMuted,
                fontSize = with(density) { (side * ViewfinderDefaults.DATE_FRACTION).toSp() },
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 2.sp,
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}

private const val POP_FROM = 0.6f
private val PROGRESS_STEP_MILLIS = (SetupPolicy.CAPTURE_MILLIS / MainViewModel.CAPTURE_TICKS).toInt()
