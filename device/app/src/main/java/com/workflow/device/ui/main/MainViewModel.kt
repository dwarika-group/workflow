package com.workflow.device.ui.main

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onStart
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import com.workflow.device.domain.attendance.DeviceZone
import com.workflow.device.domain.attendance.GreetingPolicy
import com.workflow.device.domain.attendance.PunchDecision
import com.workflow.device.domain.attendance.RecordPunchUseCase
import com.workflow.device.domain.face.AvatarSource
import com.workflow.device.domain.face.FaceCrop
import com.workflow.device.domain.face.LightingDebouncer
import com.workflow.device.domain.face.LightingIssue
import com.workflow.device.domain.face.SetupFaceUseCase
import com.workflow.device.domain.face.SetupFrame
import com.workflow.device.domain.face.SetupPolicy
import com.workflow.device.domain.face.SetupResult
import com.workflow.device.domain.face.FaceScan
import com.workflow.device.domain.face.LearnFaceUseCase
import com.workflow.device.data.log.AppLog
import com.workflow.device.domain.face.MatchFaceUseCase
import com.workflow.device.domain.face.MatchResult
import com.workflow.device.domain.face.ScanPolicy
import com.workflow.device.domain.location.PositionLock
import com.workflow.device.domain.location.PositionMonitor
import com.workflow.device.domain.location.PositionState
import com.workflow.device.domain.pairing.PairDeviceUseCase
import com.workflow.device.domain.pairing.PairingResult
import com.workflow.device.domain.screensaver.ScreensaverSource
import com.workflow.device.domain.system.BatterySource
import com.workflow.device.domain.session.SessionSource
import com.workflow.device.domain.session.SessionState
import com.workflow.device.domain.system.AppPermission
import com.workflow.device.domain.system.KioskView
import com.workflow.device.domain.system.KioskViewSink
import com.workflow.device.domain.system.KioskWidget
import com.workflow.device.domain.system.PermissionStatus
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.format.DateTimeFormatter
import java.util.Locale
import javax.inject.Inject
import kotlin.math.roundToInt

@HiltViewModel
class MainViewModel @Inject constructor(
    private val pairDevice: PairDeviceUseCase,
    private val recordPunch: RecordPunchUseCase,
    private val matchFace: MatchFaceUseCase,
    private val learnFace: LearnFaceUseCase,
    private val setupFace: SetupFaceUseCase,
    private val avatars: AvatarSource,
    private val sessions: SessionSource,
    private val position: PositionMonitor,
    private val permissions: PermissionStatus,
    private val clock: Clock,
    private val zone: DeviceZone,
    private val screensavers: ScreensaverSource,
    private val battery: BatterySource,
    private val kioskView: KioskViewSink,
) : ViewModel() {
    private val local = MutableStateFlow(LocalState())
    private val effects = Channel<MainEffect>(Channel.BUFFERED)
    private var feedbackJob: Job? = null
    private var lastFailedQr: FailedQr? = null
    private var scan: FaceScan? = null
    private var faceReleaseJob: Job? = null
    private var cameraRetryJob: Job? = null
    private var captureJob: Job? = null
    private var abandonJob: Job? = null
    private var holdJob: Job? = null
    private val setupFrames = mutableListOf<SetupFrame>()
    private val lighting = LightingDebouncer()

    @OptIn(ExperimentalCoroutinesApi::class)
    val time: StateFlow<String> = sessions.session
        .map { (it as? SessionState.Paired)?.timezone }
        .distinctUntilChanged()
        .flatMapLatest { ticks() }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(), "")

    private fun ticks(): Flow<String> = flow {
        while (true) {
            val now = clock.instant()
            emit(TIME_FORMAT.format(now.atZone(zone.zoneId())))
            val elapsed = now.toEpochMilli() % MINUTE_MILLIS
            delay(MINUTE_MILLIS - elapsed)
        }
    }

    val date: StateFlow<String> = time
        .map { DATE_FORMAT.format(clock.instant().atZone(zone.zoneId())) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(), "")

    val effect: Flow<MainEffect> = effects.receiveAsFlow()

    val state: StateFlow<MainUiState> = MutableStateFlow(MainUiState()).also { target ->
        viewModelScope.launch {
            combine(
                local,
                sessions.session,
                position.state,
                screensavers.videos,
                battery.state.map { it.low }.onStart { emit(false) }.distinctUntilChanged(),
                ::resolve,
            ).collect { target.value = it }
        }
    }.asStateFlow()

    init {
        checkPermissions()
        viewModelScope.launch {
            state.map(::describe).distinctUntilChanged().collect { AppLog.info("State: $it") }
        }
        viewModelScope.launch {
            combine(state, local.map { it.recognised }.distinctUntilChanged()) { current, recognised ->
                KioskView(
                    widget = when {
                        current.screensaverOn -> KioskWidget.SCREENSAVER
                        current.faceInView -> KioskWidget.CAMERA
                        else -> KioskWidget.CLOCK
                    },
                    faces = if (current.faceInView) listOfNotNull(recognised) else emptyList(),
                )
            }.distinctUntilChanged().collect(kioskView::publish)
        }
        viewModelScope.launch {
            sessions.session.collect { session ->
                if (session is SessionState.Paired) local.update { it.copy(sessionEndedSeen = false, pairingIssue = null) }
            }
        }
        viewModelScope.launch {
            state.map { it.idleAllowed }.distinctUntilChanged().collectLatest { allowed ->
                local.update { it.copy(idle = false) }
                if (!allowed) return@collectLatest
                delay(SCREENSAVER_AFTER.toMillis())
                local.update { it.copy(idle = true) }
            }
        }
    }

    fun onResume() {
        AppLog.info("Screen resumed")
        checkPermissions()
    }

    fun onPermissionsResult(permission: AppPermission) {
        AppLog.info("Permission answered: $permission")
        local.update { it.copy(permissionRequests = it.permissionRequests + (permission to it.requestsFor(permission) + 1)) }
        checkPermissions()
    }

    fun onPermissionAction(request: PermissionRequest) {
        AppLog.info("Permission action: ${request.permission} -> ${request.action}")
        effects.trySend(
            when (request.action) {
                PermissionAction.GRANT -> MainEffect.RequestPermission(request.permission)
                PermissionAction.OPEN_SETTINGS -> MainEffect.OpenSettings
                PermissionAction.TURN_OFF_AUTO_RESET -> MainEffect.OpenAutoResetSettings
                PermissionAction.ALLOW_DO_NOT_DISTURB -> MainEffect.OpenDoNotDisturbSettings
                PermissionAction.TURN_ON_LOCATION -> MainEffect.OpenLocationSettings
                PermissionAction.SET_HOME -> MainEffect.RequestHomeRole
            },
        )
    }

    fun onCameraFailed() {
        AppLog.warn("Camera failed, retrying in ${CAMERA_RETRY.toMillis()} ms")
        local.update { it.copy(cameraFailed = true) }
        if (cameraRetryJob?.isActive == true) return
        cameraRetryJob = viewModelScope.launch {
            delay(CAMERA_RETRY.toMillis())
            local.update { it.copy(cameraAttempt = it.cameraAttempt + 1) }
        }
    }

    fun onCameraStarted() {
        AppLog.info("Camera started")
        cameraRetryJob?.cancel()
        local.update { it.copy(cameraFailed = false) }
    }

    fun onQrDecoded(raw: String) {
        viewModelScope.launch {
            val current = local.value
            if (state.value.mode != KioskMode.PAIRING || current.pairing || current.feedback != null) return@launch
            if (current.missing.isNotEmpty()) return@launch
            if (lastFailedQr?.blocks(raw, clock.instant()) == true) return@launch
            AppLog.info("Pairing QR scanned (${raw.length} characters)")
            local.update { it.copy(pairing = true, pairingIssue = null, sessionEndedSeen = true) }
            val result = pairDevice(raw)
            AppLog.info("Pairing result: ${result::class.simpleName}")
            local.update { it.copy(pairing = false) }
            when (result) {
                is PairingResult.Paired -> {
                    lastFailedQr = null
                    showFeedback(KioskMessage.Paired(result.deviceName))
                }
                PairingResult.InvalidQr -> failPairing(raw, KioskMessage.InvalidQr, retryable = false)
                PairingResult.OtherDevice -> failPairing(raw, KioskMessage.OtherDeviceQr, retryable = false)
                is PairingResult.Rejected -> failPairing(raw, KioskMessage.PairingRefused(result.message), retryable = false)
                PairingResult.Unreachable -> failPairing(raw, KioskMessage.ServerUnreachable, retryable = true)
            }
        }
    }

    fun onFaceFrame(index: Int, crop: FaceCrop) {
        viewModelScope.launch {
            if (!state.value.faceScanEnabled) {
                cancelScan()
                return@launch
            }
            if (index == 0) {
                cancelScan()
                AppLog.info("Face scan started")
                scan = matchFace.start(viewModelScope)
            }
            val current = scan ?: return@launch
            if (current.size != index) {
                AppLog.info("Face scan reset: frame ${index + 1} arrived out of order")
                cancelScan()
                return@launch
            }
            if (current.add(crop) == ScanPolicy.FRAMES) {
                scan = null
                finishScan(current)
            }
        }
    }

    fun onFaceLost() {
        AppLog.info("Face lost")
        viewModelScope.launch { cancelScan() }
    }

    fun onFacePresence(present: Boolean) {
        AppLog.info(if (present) "Face entered the frame" else "Face left the frame")
        viewModelScope.launch {
            faceReleaseJob?.cancel()
            if (present) {
                abandonJob?.cancel()
                local.update { it.copy(faceInView = true) }
                return@launch
            }
            lighting.reset()
            local.update { it.copy(lighting = null) }
            if (local.value.setup?.processing == false) resetCapture(KioskMessage.SetupFaceLost)
            faceReleaseJob = viewModelScope.launch {
                delay(FACE_RELEASE.toMillis())
                local.update {
                    if (it.suggestion != null) AppLog.info("Suggestion dismissed: face left the frame")
                    it.copy(faceInView = false, suggestion = null, recognised = null)
                }
            }
            if (local.value.setup != null) {
                abandonJob?.cancel()
                abandonJob = viewModelScope.launch {
                    delay(SETUP_ABANDON.toMillis())
                    AppLog.info("Face setup abandoned: no face for ${SETUP_ABANDON.seconds} s")
                    endSetup()
                }
            }
        }
    }

    fun onLighting(issue: LightingIssue?) {
        val shown = synchronized(lighting) { lighting.onFrame(issue, System.nanoTime() / 1_000_000) }
        if (shown == local.value.lighting) return
        AppLog.info(if (shown == null) "Light message hidden" else "Light message shown: $shown")
        local.update { it.copy(lighting = shown) }
    }

    fun onConfirmSetup() {
        val suggestion = local.value.suggestion ?: return
        AppLog.info("Face setup confirmed for ${suggestion.employeeName} (${suggestion.employeeId})")
        cancelScan()
        setupFrames.clear()
        local.update { it.copy(suggestion = null, setup = SetupSession(suggestion)) }
    }

    fun onSetupFrame(frame: SetupFrame) {
        viewModelScope.launch {
            val session = local.value.setup ?: return@launch
            if (session.processing || session.paused || setupFrames.size >= SetupPolicy.MAX_FRAMES) return@launch
            setupFrames += frame
            if (setupFrames.size == 1) {
                AppLog.info("Face setup capture started for ${session.suggestion.employeeName}")
                local.update { it.copy(setup = it.setup?.copy(issue = null, progress = 0f)) }
                captureJob?.cancel()
                captureJob = viewModelScope.launch {
                    repeat(CAPTURE_TICKS) { tick ->
                        delay(SetupPolicy.CAPTURE_MILLIS / CAPTURE_TICKS)
                        local.update { it.copy(setup = it.setup?.copy(progress = (tick + 1f) / CAPTURE_TICKS)) }
                    }
                    finishSetup()
                }
            }
            if (setupFrames.size == SetupPolicy.MAX_FRAMES) {
                captureJob?.cancel()
                finishSetup()
            }
        }
    }

    private fun resetCapture(issue: KioskMessage) {
        if (setupFrames.isEmpty()) return
        AppLog.info("Face setup capture reset after ${setupFrames.size} frames: $issue")
        captureJob?.cancel()
        setupFrames.clear()
        local.update { it.copy(setup = it.setup?.copy(issue = issue, progress = 0f)) }
        holdIssue()
    }

    private fun holdIssue() {
        holdJob?.cancel()
        local.update { it.copy(setup = it.setup?.copy(paused = true)) }
        holdJob = viewModelScope.launch {
            delay(FEEDBACK_DURATION.toMillis())
            local.update { it.copy(setup = it.setup?.copy(paused = false, issue = null)) }
        }
    }

    private suspend fun finishSetup() {
        val session = local.value.setup ?: return
        val frames = setupFrames.toList()
        setupFrames.clear()
        AppLog.info("Face setup capture finished: ${frames.size} frames in ${SetupPolicy.CAPTURE_MILLIS} ms")
        local.update { it.copy(setup = it.setup?.copy(processing = true, progress = 1f)) }
        when (val result = setupFace(session.suggestion.employeeId, frames)) {
            is SetupResult.Saved -> {
                AppLog.info("Face setup saved for ${session.suggestion.employeeName}: ${result.kept} photos, recording a setup punch")
                endSetup()
                recordAndGreet(session.suggestion.employeeId, session.suggestion.employeeName, session.suggestion.designation, session.suggestion.gender, session.suggestion.birthDate)
            }
            is SetupResult.Failed -> {
                AppLog.info("Face setup will restart: ${result.reason}")
                local.update { it.copy(setup = it.setup?.copy(processing = false, progress = 0f, issue = KioskMessage.SetupFailed)) }
                holdIssue()
            }
        }
    }

    private fun endSetup() {
        captureJob?.cancel()
        abandonJob?.cancel()
        holdJob?.cancel()
        setupFrames.clear()
        local.update { it.copy(setup = null) }
    }

    private suspend fun recordAndGreet(employeeId: String, name: String, designation: String?, gender: String?, birthDate: String?): Boolean =
        when (val decision = recordPunch(employeeId).also { AppLog.info("Punch decision for $name: $it") }) {
            is PunchDecision.Recorded -> {
                showFeedback(
                    KioskMessage.Recognised(
                        employeeName = name,
                        status = decision.status,
                        gender = gender,
                        greetings = if (decision.firstOfDay) GreetingPolicy.greetings(birthDate, decision.date) else emptyList(),
                        designation = designation,
                        avatar = avatars.avatar(employeeId),
                    ),
                )
                true
            }
            PunchDecision.AlreadyRecorded -> {
                showFeedback(KioskMessage.AlreadyRecorded(name))
                false
            }
        }

    private suspend fun finishScan(current: FaceScan) {
        local.update { it.copy(processing = true) }
        try {
            when (val result = current.result()) {
                is MatchResult.Match -> {
                    local.update { it.copy(recognised = result.employeeId) }
                    if (recordAndGreet(result.employeeId, result.employeeName, result.designation, result.gender, result.birthDate)) {
                        AppLog.info(if (result.learnable) "Learning this face for ${result.employeeName}" else "Not learning this face")
                        if (result.learnable) learnFace(result.employeeId, result.face)
                    }
                }
                is MatchResult.Suggested -> {
                    AppLog.info("Suggesting setup for ${result.employeeName}")
                    local.update {
                        it.copy(
                            recognised = result.employeeId,
                            suggestion = Suggestion(
                                result.employeeId,
                                result.employeeName,
                                result.designation,
                                avatars.avatar(result.employeeId),
                                result.birthDate,
                                result.gender,
                            ),
                        )
                    }
                }
                is MatchResult.NoMatch -> {
                    local.update { it.copy(recognised = null) }
                    showFeedback(KioskMessage.NotRecognised)
                }
                is MatchResult.NotLive -> {
                    local.update { it.copy(recognised = null) }
                    showFeedback(KioskMessage.NotLive)
                }
            }
        } finally {
            local.update { it.copy(processing = false) }
        }
    }

    private fun cancelScan() {
        scan?.cancel()
        scan = null
    }

    private fun failPairing(raw: String, message: KioskMessage, retryable: Boolean) {
        lastFailedQr = FailedQr(raw, if (retryable) clock.instant().plus(RETRY_SAME_QR) else null)
        local.update { it.copy(pairingIssue = message) }
    }

    private fun showFeedback(message: KioskMessage) {
        AppLog.info("Feedback: $message")
        feedbackJob?.cancel()
        local.update { it.copy(feedback = message) }
        feedbackJob = viewModelScope.launch {
            delay(RESULT_DURATION.toMillis())
            local.update { it.copy(feedback = null) }
        }
    }

    private fun checkPermissions() {
        val missing = permissions.missing()
        AppLog.info("Permissions missing: ${missing.ifEmpty { "none" }}")
        local.update { it.copy(missing = missing) }
        if (AppPermission.PRECISE_LOCATION !in missing) position.start()
    }

    private fun resolve(
        local: LocalState,
        session: SessionState,
        place: PositionState,
        videos: List<String>,
        lowBattery: Boolean,
    ): MainUiState {
        val mode = when (session) {
            SessionState.Loading -> KioskMode.LOADING
            is SessionState.Paired -> KioskMode.ATTENDANCE
            is SessionState.Unpaired -> KioskMode.PAIRING
        }
        val lens = if (mode == KioskMode.ATTENDANCE) CameraLens.FRONT else CameraLens.BACK
        val missing = (local.missing + listOfNotNull(AppPermission.LOCATION_SERVICE.takeIf { place == PositionState.Disabled }))
            .distinct()
            .sorted()
        val permitted = missing.isEmpty()
        val located = place is PositionState.Locked
        val message = when {
            !permitted -> KioskMessage.PermissionsMissing(missing.map { PermissionRequest(it, permissionAction(local, it)) })
            local.feedback != null -> local.feedback
            local.cameraFailed -> KioskMessage.CameraFailed
            mode == KioskMode.ATTENDANCE && local.setup != null && local.lighting != null && !local.setup.processing -> KioskMessage.Lighting(local.lighting)
            mode == KioskMode.ATTENDANCE && local.setup != null -> local.setup.issue ?: KioskMessage.SetupTurn
            mode == KioskMode.ATTENDANCE && local.suggestion != null -> KioskMessage.Suggested(local.suggestion)
            mode == KioskMode.ATTENDANCE && local.lighting != null && place is PositionState.Locked -> KioskMessage.Lighting(local.lighting)
            mode == KioskMode.LOADING -> null
            mode == KioskMode.PAIRING -> pairingMessage(local, session as SessionState.Unpaired)
            else -> attendanceMessage(place, (session as SessionState.Paired).deviceName)
        }
        val idleAllowed = permitted && mode == KioskMode.ATTENDANCE && located && !local.cameraFailed && !local.faceInView
        return MainUiState(
            mode = mode,
            cameraOn = AppPermission.CAMERA !in missing && mode != KioskMode.LOADING,
            lens = lens,
            cameraAttempt = local.cameraAttempt,
            faceScanEnabled = permitted && mode == KioskMode.ATTENDANCE && located &&
                local.feedback == null && !local.cameraFailed && !local.processing &&
                local.suggestion == null && local.setup == null,
            setupCaptureEnabled = permitted && mode == KioskMode.ATTENDANCE && located &&
                local.feedback == null && !local.cameraFailed && local.setup?.processing == false && !local.setup.paused,
            setupProgress = local.setup?.progress,
            faceInView = permitted && mode == KioskMode.ATTENDANCE && !local.cameraFailed && local.faceInView,
            message = message,
            idleAllowed = idleAllowed,
            screensavers = videos,
            screensaverOn = idleAllowed && local.idle && videos.isNotEmpty() && !lowBattery,
            deviceName = (session as? SessionState.Paired)?.deviceName,
        )
    }

    private fun pairingMessage(local: LocalState, session: SessionState.Unpaired): KioskMessage = when {
        local.pairing -> KioskMessage.Pairing
        local.pairingIssue != null -> local.pairingIssue
        session.endedMessage != null && !local.sessionEndedSeen -> KioskMessage.PairingEnded(session.endedMessage)
        else -> KioskMessage.ScanPairingCode
    }

    private fun attendanceMessage(place: PositionState, deviceName: String): KioskMessage = when (place) {
        PositionState.Unavailable, PositionState.Searching, PositionState.Disabled -> KioskMessage.WaitingForGps
        is PositionState.Outside -> KioskMessage.OutsideLockedArea(
            place.distanceMeters.roundToInt(),
            PositionLock.LOCK_RADIUS_METERS.roundToInt(),
        )
        is PositionState.Locked -> KioskMessage.Ready(deviceName)
    }

    private fun permissionAction(local: LocalState, permission: AppPermission): PermissionAction = when {
        permission == AppPermission.HOME -> PermissionAction.SET_HOME
        permission == AppPermission.AUTO_RESET -> PermissionAction.TURN_OFF_AUTO_RESET
        permission == AppPermission.DO_NOT_DISTURB -> PermissionAction.ALLOW_DO_NOT_DISTURB
        permission == AppPermission.LOCATION_SERVICE -> PermissionAction.TURN_ON_LOCATION
        local.requestsFor(permission) >= MAX_PERMISSION_PROMPTS -> PermissionAction.OPEN_SETTINGS
        else -> PermissionAction.GRANT
    }

    private data class LocalState(
        val missing: List<AppPermission> = emptyList(),
        val permissionRequests: Map<AppPermission, Int> = emptyMap(),
        val pairing: Boolean = false,
        val pairingIssue: KioskMessage? = null,
        val sessionEndedSeen: Boolean = false,
        val feedback: KioskMessage? = null,
        val cameraFailed: Boolean = false,
        val cameraAttempt: Int = 0,
        val processing: Boolean = false,
        val faceInView: Boolean = false,
        val idle: Boolean = false,
        val suggestion: Suggestion? = null,
        val setup: SetupSession? = null,
        val lighting: LightingIssue? = null,
        val recognised: String? = null,
    ) {
        fun requestsFor(permission: AppPermission): Int = permissionRequests[permission] ?: 0
    }

    private data class SetupSession(
        val suggestion: Suggestion,
        val processing: Boolean = false,
        val progress: Float = 0f,
        val issue: KioskMessage? = null,
        val paused: Boolean = false,
    )

    private data class FailedQr(val raw: String, val retryAt: Instant?) {
        fun blocks(candidate: String, now: Instant): Boolean =
            candidate == raw && (retryAt == null || now.isBefore(retryAt))
    }

    companion object {
        val FEEDBACK_DURATION: Duration = Duration.ofMillis(1_500)
        val RESULT_DURATION: Duration = Duration.ofMillis(3_000)
        val RETRY_SAME_QR: Duration = Duration.ofSeconds(5)
        val FACE_RELEASE: Duration = Duration.ofSeconds(1)
        val CAMERA_RETRY: Duration = Duration.ofSeconds(3)
        val SCREENSAVER_AFTER: Duration = Duration.ofMinutes(5)
        val SETUP_ABANDON: Duration = Duration.ofSeconds(10)
        const val CAPTURE_TICKS = 50
        val TIME_FORMAT: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT)
        val DATE_FORMAT: DateTimeFormatter = DateTimeFormatter.ofPattern("EEE MMM d, yyyy", Locale.ENGLISH)
        private const val MINUTE_MILLIS = 60_000L
        const val MAX_PERMISSION_PROMPTS = 2
    }
}

private fun describe(state: MainUiState): String = buildString {
    append("mode=").append(state.mode)
    append(", camera=").append(if (state.cameraOn) "on ${state.lens}" else "off")
    append(", attempt=").append(state.cameraAttempt)
    append(", faceScan=").append(state.faceScanEnabled)
    append(", faceInView=").append(state.faceInView)
    append(", setupCapture=").append(state.setupCaptureEnabled)
    append(", setupProgress=").append(state.setupProgress)
    append(", screensaver=").append(state.screensaverOn)
    append(", videos=").append(state.screensavers.size)
    append(", message=").append(state.message)
}
