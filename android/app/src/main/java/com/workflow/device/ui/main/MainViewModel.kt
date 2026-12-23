package com.workflow.device.ui.main

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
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
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import com.workflow.device.domain.attendance.DeviceZone
import com.workflow.device.domain.attendance.GreetingPolicy
import com.workflow.device.domain.attendance.PunchDecision
import com.workflow.device.domain.attendance.RecordPunchUseCase
import com.workflow.device.domain.face.FaceCrop
import com.workflow.device.domain.face.FaceScan
import com.workflow.device.domain.face.LearnFaceUseCase
import com.workflow.device.domain.face.MatchFaceUseCase
import com.workflow.device.domain.face.MatchResult
import com.workflow.device.domain.face.ScanPolicy
import com.workflow.device.domain.location.PositionLock
import com.workflow.device.domain.location.PositionMonitor
import com.workflow.device.domain.location.PositionState
import com.workflow.device.domain.pairing.PairDeviceUseCase
import com.workflow.device.domain.pairing.PairingResult
import com.workflow.device.domain.screensaver.ScreensaverSource
import com.workflow.device.domain.session.SessionSource
import com.workflow.device.domain.session.SessionState
import com.workflow.device.domain.system.AppPermission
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
    private val sessions: SessionSource,
    private val position: PositionMonitor,
    private val permissions: PermissionStatus,
    private val clock: Clock,
    private val zone: DeviceZone,
    private val screensavers: ScreensaverSource,
) : ViewModel() {
    private val local = MutableStateFlow(LocalState())
    private val effects = Channel<MainEffect>(Channel.BUFFERED)
    private var feedbackJob: Job? = null
    private var lastFailedQr: FailedQr? = null
    private var scan: FaceScan? = null
    private var faceReleaseJob: Job? = null
    private var cameraRetryJob: Job? = null

    val time: StateFlow<String> = flow {
        while (true) {
            val now = clock.instant()
            emit(TIME_FORMAT.format(now.atZone(zone.zoneId())))
            val elapsed = now.toEpochMilli() % MINUTE_MILLIS
            delay(MINUTE_MILLIS - elapsed)
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(), "")

    val effect: Flow<MainEffect> = effects.receiveAsFlow()

    val state: StateFlow<MainUiState> = MutableStateFlow(MainUiState()).also { target ->
        viewModelScope.launch {
            combine(local, sessions.session, position.state, screensavers.videos, ::resolve).collect { target.value = it }
        }
    }.asStateFlow()

    init {
        checkPermissions()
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
        checkPermissions()
    }

    fun onPermissionsResult(permission: AppPermission) {
        local.update { it.copy(permissionRequests = it.permissionRequests + (permission to it.requestsFor(permission) + 1)) }
        checkPermissions()
    }

    fun onPermissionAction(request: PermissionRequest) {
        effects.trySend(
            when (request.action) {
                PermissionAction.GRANT -> MainEffect.RequestPermission(request.permission)
                PermissionAction.OPEN_SETTINGS -> MainEffect.OpenSettings
                PermissionAction.TURN_OFF_AUTO_RESET -> MainEffect.OpenAutoResetSettings
                PermissionAction.TURN_ON_LOCATION -> MainEffect.OpenLocationSettings
                PermissionAction.SET_HOME -> MainEffect.RequestHomeRole
            },
        )
    }

    fun onCameraFailed() {
        local.update { it.copy(cameraFailed = true) }
        if (cameraRetryJob?.isActive == true) return
        cameraRetryJob = viewModelScope.launch {
            delay(CAMERA_RETRY.toMillis())
            local.update { it.copy(cameraAttempt = it.cameraAttempt + 1) }
        }
    }

    fun onCameraStarted() {
        cameraRetryJob?.cancel()
        local.update { it.copy(cameraFailed = false) }
    }

    fun onQrDecoded(raw: String) {
        viewModelScope.launch {
            val current = local.value
            if (state.value.mode != KioskMode.PAIRING || current.pairing || current.feedback != null) return@launch
            if (current.missing.isNotEmpty()) return@launch
            if (lastFailedQr?.blocks(raw, clock.instant()) == true) return@launch
            local.update { it.copy(pairing = true, pairingIssue = null, sessionEndedSeen = true) }
            val result = pairDevice(raw)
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
                scan = matchFace.start(viewModelScope)
            }
            val current = scan ?: return@launch
            if (current.size != index) {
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
        viewModelScope.launch { cancelScan() }
    }

    fun onFacePresence(present: Boolean) {
        viewModelScope.launch {
            faceReleaseJob?.cancel()
            if (present) {
                local.update { it.copy(faceInView = true) }
                return@launch
            }
            faceReleaseJob = viewModelScope.launch {
                delay(FACE_RELEASE.toMillis())
                local.update { it.copy(faceInView = false) }
            }
        }
    }

    private suspend fun finishScan(current: FaceScan) {
        local.update { it.copy(processing = true) }
        try {
            when (val result = current.result()) {
                is MatchResult.Match -> when (val decision = recordPunch(result.employeeId)) {
                    is PunchDecision.Recorded -> {
                        showFeedback(
                            KioskMessage.Recognised(
                                employeeName = result.employeeName,
                                status = decision.status,
                                gender = result.gender,
                                greetings = if (decision.firstOfDay) {
                                    GreetingPolicy.greetings(result.birthDate, result.gender, decision.date)
                                } else {
                                    emptyList()
                                },
                            ),
                        )
                        learnFace(result.employeeId, result.face)
                    }
                    PunchDecision.AlreadyRecorded -> showFeedback(KioskMessage.AlreadyRecorded(result.employeeName))
                }
                is MatchResult.NoMatch -> showFeedback(KioskMessage.NotRecognised)
                is MatchResult.NotLive -> showFeedback(KioskMessage.NotLive)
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
        feedbackJob?.cancel()
        local.update { it.copy(feedback = message) }
        feedbackJob = viewModelScope.launch {
            delay(FEEDBACK_DURATION.toMillis())
            local.update { it.copy(feedback = null) }
        }
    }

    private fun checkPermissions() {
        val missing = permissions.missing()
        local.update { it.copy(missing = missing) }
        if (AppPermission.PRECISE_LOCATION !in missing) position.start()
    }

    private fun resolve(
        local: LocalState,
        session: SessionState,
        place: PositionState,
        videos: List<String>,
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
            mode == KioskMode.LOADING -> null
            mode == KioskMode.PAIRING -> pairingMessage(local, session as SessionState.Unpaired)
            else -> attendanceMessage(place, (session as SessionState.Paired).deviceName)
        }
        val idleAllowed = permitted && mode == KioskMode.ATTENDANCE && located && !local.cameraFailed && !local.faceInView
        return MainUiState(
            mode = mode,
            cameraOn = permitted && mode != KioskMode.LOADING,
            lens = lens,
            cameraAttempt = local.cameraAttempt,
            faceScanEnabled = permitted && mode == KioskMode.ATTENDANCE && located &&
                local.feedback == null && !local.cameraFailed && !local.processing,
            faceInView = permitted && mode == KioskMode.ATTENDANCE && !local.cameraFailed && local.faceInView,
            message = message,
            idleAllowed = idleAllowed,
            screensavers = videos,
            screensaverOn = idleAllowed && local.idle && videos.isNotEmpty(),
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
    ) {
        fun requestsFor(permission: AppPermission): Int = permissionRequests[permission] ?: 0
    }

    private data class FailedQr(val raw: String, val retryAt: Instant?) {
        fun blocks(candidate: String, now: Instant): Boolean =
            candidate == raw && (retryAt == null || now.isBefore(retryAt))
    }

    companion object {
        val FEEDBACK_DURATION: Duration = Duration.ofMillis(1_500)
        val RETRY_SAME_QR: Duration = Duration.ofSeconds(5)
        val FACE_RELEASE: Duration = Duration.ofSeconds(1)
        val CAMERA_RETRY: Duration = Duration.ofSeconds(3)
        val SCREENSAVER_AFTER: Duration = Duration.ofMinutes(5)
        val TIME_FORMAT: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT)
        private const val MINUTE_MILLIS = 60_000L
        const val MAX_PERMISSION_PROMPTS = 2
    }
}
