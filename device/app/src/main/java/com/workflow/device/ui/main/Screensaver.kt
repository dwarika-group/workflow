package com.workflow.device.ui.main

import android.widget.VideoView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.workflow.device.data.log.AppLog
import com.workflow.device.ui.theme.Black

@Composable
fun Screensaver(videos: List<String>, modifier: Modifier = Modifier) {
    if (videos.isEmpty()) return
    var index by remember { mutableIntStateOf(0) }
    val playlist by rememberUpdatedState(videos)
    var videoSize by remember { mutableStateOf(DEFAULT_VIDEO_SIZE) }
    val path = videos[index % videos.size]
    BoxWithConstraints(
        modifier.fillMaxSize().clipToBounds().background(Black),
        contentAlignment = Alignment.Center,
    ) {
        val scale = maxOf(maxWidth.value / videoSize.width, maxHeight.value / videoSize.height)
        AndroidView(
            modifier = Modifier.requiredSize((videoSize.width * scale).dp, (videoSize.height * scale).dp),
            factory = { context ->
                VideoView(context).apply {
                    setOnPreparedListener { player ->
                        AppLog.info("Screensaver video ${player.videoWidth}x${player.videoHeight}, ${player.duration} ms")
                        if (player.videoWidth > 0 && player.videoHeight > 0) {
                            videoSize = IntSize(player.videoWidth, player.videoHeight)
                        }
                    }
                    val advance = {
                        val list = playlist
                        val current = tag as? String
                        val next = ((list.indexOf(current).takeIf { it >= 0 } ?: index) + 1) % list.size
                        if (list[next] == current) {
                            seekTo(0)
                            start()
                        } else {
                            index = next
                        }
                    }
                    setOnCompletionListener { advance() }
                    setOnErrorListener { _, what, extra ->
                        AppLog.warn("Screensaver video failed: $tag (error $what, $extra)")
                        if (playlist.size > 1) advance()
                        true
                    }
                }
            },
            update = { view ->
                if (view.tag != path) {
                    AppLog.info("Screensaver playing ${index % videos.size + 1} of ${videos.size}: ${path.substringAfterLast('/')}")
                    view.tag = path
                    view.setVideoPath(path)
                    view.start()
                }
            },
            onRelease = { it.stopPlayback() },
        )
    }
}

private val DEFAULT_VIDEO_SIZE = IntSize(1080, 1920)
