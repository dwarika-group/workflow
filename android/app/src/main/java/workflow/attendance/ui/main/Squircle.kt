package workflow.attendance.ui.main

import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sign
import kotlin.math.sin

class SquircleShape(
    private val corner: Dp,
    private val exponent: Float = SQUIRCLE_EXPONENT,
) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline =
        Outline.Generic(squirclePath(Rect(0f, 0f, size.width, size.height), with(density) { corner.toPx() }, exponent))
}

fun squirclePath(rect: Rect, corner: Float, exponent: Float = SQUIRCLE_EXPONENT): Path {
    val radius = corner.coerceIn(0f, min(rect.width, rect.height) / 2)
    val power = 2f / exponent
    val corners = listOf(
        Triple(rect.left + radius, rect.top + radius, PI),
        Triple(rect.right - radius, rect.top + radius, PI * 1.5),
        Triple(rect.right - radius, rect.bottom - radius, 0.0),
        Triple(rect.left + radius, rect.bottom - radius, PI * 0.5),
    )
    return Path().apply {
        var first = true
        corners.forEach { (cx, cy, start) ->
            for (step in 0..CORNER_STEPS) {
                val angle = start + (PI / 2) * step / CORNER_STEPS
                val c = cos(angle)
                val s = sin(angle)
                val x = cx + radius * sign(c).toFloat() * abs(c).pow(power.toDouble()).toFloat()
                val y = cy + radius * sign(s).toFloat() * abs(s).pow(power.toDouble()).toFloat()
                if (first) moveTo(x, y) else lineTo(x, y)
                first = false
            }
        }
        close()
    }
}

private const val SQUIRCLE_EXPONENT = 4f
private const val CORNER_STEPS = 32
