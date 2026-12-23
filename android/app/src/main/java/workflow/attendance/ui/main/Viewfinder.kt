package workflow.attendance.ui.main

import androidx.annotation.DrawableRes
import androidx.camera.core.ImageAnalysis
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import workflow.attendance.R
import workflow.attendance.ui.camera.CameraPreview
import workflow.attendance.ui.theme.Black

enum class ViewfinderIcon(@DrawableRes val drawable: Int) {
    VERIFIED(R.drawable.ic_verified),
    HAND(R.drawable.ic_hand),
    FACE_OFF(R.drawable.ic_face_off),
}

object ViewfinderDefaults {
    const val SIZE_FRACTION = 0.5f
    val BorderWidth = 6.dp
    val CornerRadius = 28.dp
    const val ICON_FRACTION = 0.45f
    const val BACKDROP_ALPHA = 0.6f
    const val CLOCK_FRACTION = 0.22f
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
) {
    val border by animateColorAsState(tone.color(), label = "viewfinder-border")
    val window = remember { SquircleShape(ViewfinderDefaults.CornerRadius) }
    Box(
        modifier = modifier
            .size(side)
            .drawBehind {
                val width = ViewfinderDefaults.BorderWidth.toPx()
                val edge = squirclePath(
                    Rect(width, width, size.width - width, size.height - width),
                    ViewfinderDefaults.CornerRadius.toPx(),
                )
                clipPath(edge, ClipOp.Difference) {
                    drawPath(edge, border, style = Stroke(width = width * 2))
                }
            }
            .padding(ViewfinderDefaults.BorderWidth)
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
        AnimatedVisibility(
            visible = icon != null || clock != null,
            modifier = Modifier.fillMaxSize(),
            enter = fadeIn(),
            exit = fadeOut(),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Black.copy(alpha = ViewfinderDefaults.BACKDROP_ALPHA)),
            )
        }
        var shown by remember { mutableStateOf(icon) }
        if (icon != null) shown = icon
        AnimatedVisibility(
            visible = icon != null,
            modifier = Modifier.align(Alignment.Center),
            enter = fadeIn() + scaleIn(initialScale = 0.6f),
            exit = fadeOut(),
        ) {
            Icon(
                painter = painterResource((shown ?: ViewfinderIcon.VERIFIED).drawable),
                contentDescription = null,
                tint = border,
                modifier = Modifier.size(side * ViewfinderDefaults.ICON_FRACTION),
            )
        }
        AnimatedVisibility(
            visible = icon == null && clock != null,
            modifier = Modifier.align(Alignment.Center),
            enter = fadeIn(),
            exit = fadeOut(),
        ) {
            Text(
                text = clock.orEmpty(),
                color = border,
                fontSize = with(LocalDensity.current) { (side * ViewfinderDefaults.CLOCK_FRACTION).toSp() },
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}
