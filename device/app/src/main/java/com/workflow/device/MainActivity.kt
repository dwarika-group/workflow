package com.workflow.device

import android.graphics.Color
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.launch
import com.workflow.device.data.face.FaceAnalyzerFactory
import com.workflow.device.data.scan.QrAnalyzerFactory
import com.workflow.device.data.log.AppLog
import com.workflow.device.data.sound.SoundEffects
import com.workflow.device.data.system.BatteryMonitor
import com.workflow.device.data.speech.MessageSpeaker
import com.workflow.device.domain.session.SessionSource
import com.workflow.device.domain.session.SessionState
import com.workflow.device.service.KioskService
import com.workflow.device.ui.main.MainScreen
import com.workflow.device.ui.main.MainViewModel
import com.workflow.device.ui.theme.DeviceTheme
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var qrAnalyzers: QrAnalyzerFactory
    @Inject lateinit var faceAnalyzers: FaceAnalyzerFactory
    @Inject lateinit var sessions: SessionSource
    @Inject lateinit var speaker: MessageSpeaker
    @Inject lateinit var sounds: SoundEffects
    @Inject lateinit var battery: BatteryMonitor

    private val viewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.BLACK),
            navigationBarStyle = SystemBarStyle.dark(Color.BLACK),
        )
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.attributes = window.attributes.apply {
            layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        hideSystemBars()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = Unit
        })
        setContent {
            DeviceTheme {
                MainScreen(
                    viewModel = viewModel,
                    qrAnalyzers = qrAnalyzers,
                    faceAnalyzers = faceAnalyzers,
                    speaker = speaker,
                    sounds = sounds,
                    battery = battery,
                )
            }
        }
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                sessions.session.collect { session ->
                    if (session is SessionState.Paired) KioskService.start(this@MainActivity)
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        AppLog.info("Activity started")
    }

    override fun onResume() {
        super.onResume()
        AppLog.info("Activity resumed")
    }

    override fun onPause() {
        AppLog.info("Activity paused")
        super.onPause()
    }

    override fun onStop() {
        AppLog.info("Activity stopped")
        super.onStop()
    }

    override fun onDestroy() {
        AppLog.info("Activity destroyed")
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        AppLog.info("window focus: $hasFocus")
        if (hasFocus) hideSystemBars()
    }

    private fun hideSystemBars() {
        WindowCompat.getInsetsController(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }
}
