package com.workflow.device.ui.main

import android.widget.VideoView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.workflow.device.ui.theme.Black

@Composable
fun Screensaver(videos: List<String>, modifier: Modifier = Modifier) {
    if (videos.isEmpty()) return
    var index by remember { mutableIntStateOf(0) }
    val playlist by rememberUpdatedState(videos)
    val path = videos[index % videos.size]
    Box(modifier.fillMaxSize().background(Black), contentAlignment = Alignment.Center) {
        AndroidView(
            factory = { context ->
                VideoView(context).apply {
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
                    setOnErrorListener { _, _, _ ->
                        if (playlist.size > 1) advance()
                        true
                    }
                }
            },
            update = { view ->
                if (view.tag != path) {
                    view.tag = path
                    view.setVideoPath(path)
                    view.start()
                }
            },
            onRelease = { it.stopPlayback() },
        )
    }
}
