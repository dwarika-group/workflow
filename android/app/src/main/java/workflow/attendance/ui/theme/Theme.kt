package workflow.attendance.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val ColorScheme = darkColorScheme(
    primary = Primary,
    secondary = Secondary,
    error = Error,
    onError = OnError,
    background = Black,
    surface = Black,
)

@Composable
fun AttendanceTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = ColorScheme, typography = Typography, content = content)
}
