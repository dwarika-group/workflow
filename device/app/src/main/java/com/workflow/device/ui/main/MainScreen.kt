package com.workflow.device.ui.main

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.animation.togetherWith
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import com.workflow.device.R
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.workflow.device.data.face.FaceAnalyzerFactory
import com.workflow.device.data.face.FaceFrameListener
import com.workflow.device.data.scan.QrAnalyzerFactory
import com.workflow.device.data.log.AppLog
import com.workflow.device.data.sound.SoundEffect
import com.workflow.device.data.sound.SoundEffects
import com.workflow.device.data.speech.Utterance
import com.workflow.device.data.system.BatteryMonitor
import com.workflow.device.data.speech.MessageSpeaker
import com.workflow.device.data.system.AndroidHomeRole
import com.workflow.device.data.system.AndroidPermissionStatus
import com.workflow.device.domain.face.FaceCrop
import com.workflow.device.domain.face.LightingIssue
import com.workflow.device.domain.face.SetupFrame
import com.workflow.device.domain.system.AppPermission
import com.workflow.device.ui.theme.Black
import com.workflow.device.ui.theme.White
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first

@Composable
fun MainScreen(
    viewModel: MainViewModel,
    qrAnalyzers: QrAnalyzerFactory,
    faceAnalyzers: FaceAnalyzerFactory,
    speaker: MessageSpeaker,
    sounds: SoundEffects,
    battery: BatteryMonitor,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val time by viewModel.time.collectAsStateWithLifecycle()
    val date by viewModel.date.collectAsStateWithLifecycle()
    val snackbars = state.message?.let { snackbarItems(it) }.orEmpty()
    val spoken = spokenReply(state.message)
    LaunchedEffect(state.message) {
        val effect = soundEffectFor(state.message)
        if (effect != null) {
            sounds.play(effect)
            if (spoken.isNotEmpty()) delay(effect.millis)
        }
        speaker.speak(spoken)
    }
    val batteryState by battery.state.collectAsStateWithLifecycle(initialValue = null)
    val batteryPercent = batteryState?.percent
    val lowBattery = batteryState?.charging == false && batteryPercent?.let { it < LOW_BATTERY_PERCENT } == true
    val lowBatteryText = stringResource(R.string.message_low_battery)
    val lowBatterySpeech = stringResource(R.string.speech_low_battery)
    val currentMessage by rememberUpdatedState(state.message)
    LaunchedEffect(lowBattery) {
        if (!lowBattery) return@LaunchedEffect
        AppLog.warn("Battery low, alert started")
        while (true) {
            snapshotFlow { soundEffectFor(currentMessage) == null }.first { it }
            sounds.play(SoundEffect.LOW_BATTERY)
            delay(SoundEffect.LOW_BATTERY.millis)
            speaker.speak(listOf(Utterance(lowBatterySpeech)))
            delay(LOW_BATTERY_REPEAT_MILLIS)
        }
    }
    val context = LocalContext.current
    var requested by remember { mutableStateOf<AppPermission?>(null) }
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { requested?.let(viewModel::onPermissionsResult) }
    val homeRoleLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { }

    LaunchedEffect(viewModel) {
        viewModel.effect.collect { effect ->
            when (effect) {
                is MainEffect.RequestPermission -> {
                    requested = effect.permission
                    permissionLauncher.launch(AndroidPermissionStatus.runtimeFor(effect.permission))
                }
                MainEffect.RequestHomeRole -> AndroidHomeRole.requestIntent(context)?.let { homeRoleLauncher.launch(it) }
                MainEffect.OpenSettings -> context.startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
                MainEffect.OpenAutoResetSettings -> context.startActivity(
                    Intent(Intent.ACTION_AUTO_REVOKE_PERMISSIONS, Uri.fromParts("package", context.packageName, null))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
                MainEffect.OpenDoNotDisturbSettings -> context.startActivity(
                    Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
                MainEffect.OpenLocationSettings -> context.startActivity(
                    Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
            }
        }
    }

    LifecycleResumeEffect(viewModel) {
        viewModel.onResume()
        onPauseOrDispose { }
    }

    val scanningQr = state.mode == KioskMode.PAIRING && state.cameraOn
    val scanningFaces = state.mode == KioskMode.ATTENDANCE && state.cameraOn
    val analyzer = remember(scanningQr, scanningFaces) {
        when {
            scanningQr -> qrAnalyzers.create(viewModel::onQrDecoded)
            scanningFaces -> faceAnalyzers.create(
                enabled = { viewModel.state.value.faceScanEnabled },
                setup = { viewModel.state.value.setupCaptureEnabled },
                listener = object : FaceFrameListener {
                    override fun onFaceFrame(index: Int, crop: FaceCrop) = viewModel.onFaceFrame(index, crop)
                    override fun onSetupFrame(frame: SetupFrame) = viewModel.onSetupFrame(frame)
                    override fun onLighting(issue: LightingIssue?) = viewModel.onLighting(issue)
                    override fun onFaceLost() = viewModel.onFaceLost()
                    override fun onFacePresence(present: Boolean) = viewModel.onFacePresence(present)
                },
            )
            else -> null
        }
    }
    DisposableEffect(analyzer) {
        onDispose { analyzer?.close() }
    }

    val window = LocalActivity.current?.window
    val brightness by animateFloatAsState(
        targetValue = when {
            state.faceInView -> SCAN_BRIGHTNESS
            state.screensaverOn -> SCREENSAVER_BRIGHTNESS
            else -> CLOCK_BRIGHTNESS
        },
        animationSpec = tween(ViewfinderDefaults.FADE_MILLIS),
        label = "screen-brightness",
    )
    val background by animateColorAsState(
        targetValue = if (state.faceInView) White else Black,
        animationSpec = tween(ViewfinderDefaults.FADE_MILLIS),
        label = "screen-background",
    )
    LaunchedEffect(state.faceInView, state.screensaverOn) {
        val level = when {
            state.faceInView -> "scan"
            state.screensaverOn -> "screensaver"
            else -> "clock"
        }
        AppLog.info("Brightness: $level")
    }
    LaunchedEffect(window) {
        window ?: return@LaunchedEffect
        snapshotFlow { brightness }.collect { level ->
            window.attributes = window.attributes.apply { screenBrightness = level }
        }
    }

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .drawBehind { drawRect(background) },
    ) {
        val side = minOf(maxWidth, maxHeight) * ViewfinderDefaults.SIZE_FRACTION
        Viewfinder(
            side = side,
            tone = state.tone,
            progress = state.setupProgress,
            cameraOn = state.cameraOn,
            lens = state.lens,
            attempt = state.cameraAttempt,
            analyzer = analyzer,
            icon = when (state.message) {
                is KioskMessage.Paired, is KioskMessage.Recognised -> ViewfinderIcon.VERIFIED
                is KioskMessage.AlreadyRecorded -> ViewfinderIcon.HAND
                KioskMessage.NotRecognised, KioskMessage.NotLive -> ViewfinderIcon.FACE_OFF
                KioskMessage.WaitingForGps -> ViewfinderIcon.GPS
                else -> null
            },
            date = date,
            deviceName = state.deviceName,
            clock = time.takeIf {
                state.message is KioskMessage.PermissionsMissing || state.message == KioskMessage.CameraFailed ||
                    (state.mode == KioskMode.ATTENDANCE && state.cameraOn && state.message != KioskMessage.CameraFailed && !state.faceInView)
            },
            onCameraStarted = viewModel::onCameraStarted,
            onCameraFailed = viewModel::onCameraFailed,
            modifier = Modifier
                .align(Alignment.TopCenter)
                .offset(y = maxHeight / 2 - maxHeight / 2 / 3 - side / 2),
        )
        val density = LocalDensity.current
        val below = with(density) { SNACKBAR_BOTTOM.roundToPx() } + WindowInsets.navigationBars.getBottom(density)
        val batteryRoom by animateDpAsState(
            targetValue = if (lowBattery) BATTERY_ROOM else 0.dp,
            animationSpec = tween(SNACKBAR_IN_MILLIS, easing = SnackbarRise),
            label = "battery-room",
        )
        AnimatedContent(
            targetState = snackbars,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(start = 20.dp, end = 20.dp, bottom = SNACKBAR_BOTTOM + batteryRoom),
            transitionSpec = {
                val enter = slideInVertically(tween(SNACKBAR_IN_MILLIS, delayMillis = SNACKBAR_OUT_MILLIS, easing = SnackbarRise)) { it + below }
                val exit = slideOutVertically(tween(SNACKBAR_OUT_MILLIS, easing = FastOutLinearInEasing)) { it + below }
                (enter togetherWith exit).using(SizeTransform(clip = false))
            },
            contentAlignment = Alignment.BottomCenter,
            label = "snackbars",
        ) { items ->
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items.forEach { item ->
                    MessageSnackbar(item = item, onPermissionAction = viewModel::onPermissionAction, onConfirm = viewModel::onConfirmSetup)
                }
            }
        }
        AnimatedVisibility(
            visible = state.screensaverOn,
            enter = fadeIn(tween(ViewfinderDefaults.FADE_MILLIS)),
            exit = fadeOut(tween(ViewfinderDefaults.FADE_MILLIS)),
        ) {
            Screensaver(videos = state.screensavers)
        }
        AnimatedVisibility(
            visible = lowBattery,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(start = 20.dp, end = 20.dp, bottom = SNACKBAR_BOTTOM),
            enter = slideInVertically(tween(SNACKBAR_IN_MILLIS, easing = SnackbarRise)) { it + below },
            exit = slideOutVertically(tween(SNACKBAR_OUT_MILLIS, easing = FastOutLinearInEasing)) { it + below },
        ) {
            MessageSnackbar(
                item = SnackbarItem(lowBatteryText, if ((batteryPercent ?: 0) < CRITICAL_BATTERY_PERCENT) Tone.ERROR else Tone.WARNING),
                onPermissionAction = viewModel::onPermissionAction,
                onConfirm = viewModel::onConfirmSetup,
            )
        }
    }
}

private const val SCAN_BRIGHTNESS = 1f
private const val SCREENSAVER_BRIGHTNESS = 0.75f
private const val CLOCK_BRIGHTNESS = 0.5f
private const val SNACKBAR_IN_MILLIS = 460
private const val SNACKBAR_OUT_MILLIS = 220
private val SNACKBAR_BOTTOM = 24.dp
private val BATTERY_ROOM = 70.dp
private const val LOW_BATTERY_PERCENT = 25
private const val CRITICAL_BATTERY_PERCENT = 10
private const val LOW_BATTERY_REPEAT_MILLIS = 60_000L
private val SnackbarRise = CubicBezierEasing(0.34f, 1.25f, 0.64f, 1f)
