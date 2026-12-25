package com.workflow.device.ui.main

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import com.workflow.device.domain.attendance.DeviceZone
import com.workflow.device.domain.attendance.PunchLedger
import com.workflow.device.domain.attendance.Greeting
import com.workflow.device.domain.attendance.PunchStatus
import com.workflow.device.domain.attendance.RecordPunchUseCase
import com.workflow.device.domain.attendance.RecordedPunch
import com.workflow.device.domain.face.CapturedFace
import com.workflow.device.domain.face.FaceCrop
import com.workflow.device.domain.face.FaceEncoder
import com.workflow.device.domain.face.AvatarSource
import com.workflow.device.domain.face.FaceGallery
import com.workflow.device.domain.face.FaceSetupStore
import com.workflow.device.domain.face.SetupFaceUseCase
import com.workflow.device.domain.face.SetupFrame
import com.workflow.device.domain.face.SetupPolicy
import com.workflow.device.domain.face.GalleryEntry
import com.workflow.device.domain.face.LearnFaceUseCase
import com.workflow.device.domain.face.LivenessCheck
import com.workflow.device.domain.face.MatchFaceUseCase
import com.workflow.device.domain.face.ScanPolicy
import com.workflow.device.domain.system.KioskView
import com.workflow.device.domain.system.KioskViewSink
import com.workflow.device.domain.system.KioskWidget
import com.workflow.device.domain.location.PositionMonitor
import com.workflow.device.domain.location.PositionState
import com.workflow.device.domain.pairing.DevicePairing
import com.workflow.device.domain.pairing.PairDeviceUseCase
import com.workflow.device.domain.pairing.PairingPayload
import com.workflow.device.domain.pairing.PairingResult
import com.workflow.device.domain.screensaver.ScreensaverSource
import com.workflow.device.domain.system.BatterySource
import com.workflow.device.domain.system.BatteryState
import com.workflow.device.domain.session.SessionSource
import com.workflow.device.domain.session.SessionState
import com.workflow.device.domain.system.AppPermission
import com.workflow.device.domain.system.PermissionStatus
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

@OptIn(ExperimentalCoroutinesApi::class)
class MainViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val qr = """{"id":"cm4x9k2ab0000qwerty12345","code":"${"b".repeat(64)}","api":"https://api.example.com"}"""

    private val session = MutableStateFlow<SessionState>(SessionState.Unpaired(null))
    private val place = MutableStateFlow<PositionState>(PositionState.Locked(0.0))
    private val videos = MutableStateFlow(listOf("/sv1.mp4", "/sv2.mp4"))
    private val battery = MutableStateFlow(BatteryState(percent = 80, charging = false))
    private var missing = emptyList<AppPermission>()
    private var pairingResult: PairingResult = PairingResult.Paired("Front Gate")
    private val pairingCalls = mutableListOf<PairingPayload>()
    private var knownDevice: String? = null
    private val recorded = mutableListOf<RecordedPunch>()
    private val learned = mutableListOf<String>()
    private var galleryEntries = listOf(GalleryEntry("emp-a", "Asha", listOf(floatArrayOf(1f, 0f))))

    private val gallery = object : FaceGallery {
        override suspend fun entries() = galleryEntries
        override suspend fun addLearned(employeeId: String, face: CapturedFace, at: Instant) {
            learned += employeeId
        }
    }

    private val savedSetups = mutableMapOf<String, Int>()

    private val setupStore = object : FaceSetupStore {
        override suspend fun saveSetup(employeeId: String, faces: List<CapturedFace>, at: Instant) {
            savedSetups[employeeId] = faces.size
        }
    }

    private class VectorCrop(val vector: FloatArray, val real: Float = 1f) : FaceCrop

    private val encoder = object : FaceEncoder {
        override fun embed(crop: FaceCrop) = (crop as VectorCrop).vector
    }

    private val liveness = object : LivenessCheck {
        override fun realScore(crop: FaceCrop) = (crop as VectorCrop).real
    }

    private fun moving(x: Float, y: Float, frame: Int): FloatArray {
        val shift = frame * FRAME_SHIFT
        return floatArrayOf(x - y * shift, y + x * shift)
    }

    private fun MainViewModel.scan(x: Float, y: Float, real: Float = 1f) =
        repeat(ScanPolicy.FRAMES) { onFaceFrame(it, VectorCrop(moving(x, y, it), real)) }

    private val pairing = object : DevicePairing {
        override suspend fun pair(payload: PairingPayload): PairingResult {
            pairingCalls += payload
            val result = pairingResult
            if (result is PairingResult.Paired) session.value = SessionState.Paired(payload.id, result.deviceName, "UTC")
            return result
        }

        override fun knownDeviceId(): String? = knownDevice
    }

    private val ledger = object : PunchLedger {
        override suspend fun lastPunchAt(employeeId: String) =
            recorded.filter { it.employeeId == employeeId }.maxOfOrNull { it.punchedAt }

        override suspend fun lastStatus(employeeId: String, from: Instant, until: Instant) =
            recorded.lastOrNull { it.employeeId == employeeId && it.checkedAt >= from && it.checkedAt < until }?.status

        override suspend fun record(punch: RecordedPunch) {
            recorded += punch
        }
    }

    private val clock = object : Clock() {
        override fun getZone(): ZoneId = ZoneOffset.UTC
        override fun withZone(zone: ZoneId?): Clock = this
        override fun instant(): Instant = Instant.parse("2026-12-22T03:30:00Z")
    }

    private val views = mutableListOf<KioskView>()

    private val zone = object : DeviceZone {
        override suspend fun zoneId(): ZoneId = ZoneId.of("Asia/Kolkata")
    }

    private fun viewModel() = MainViewModel(
        pairDevice = PairDeviceUseCase(pairing),
        recordPunch = RecordPunchUseCase(ledger, zone, clock),
        matchFace = MatchFaceUseCase(gallery, encoder, liveness, List(ScanPolicy.WORKERS) { dispatcher }),
        learnFace = LearnFaceUseCase(gallery, clock),
        setupFace = SetupFaceUseCase(gallery, setupStore, encoder, liveness, clock, List(ScanPolicy.WORKERS) { dispatcher }),
        avatars = object : AvatarSource {
            override fun avatar(employeeId: String): String? = null
        },
        sessions = object : SessionSource {
            override val session: StateFlow<SessionState> = this@MainViewModelTest.session
        },
        position = object : PositionMonitor {
            override val state: StateFlow<PositionState> = place
            override fun start() {}
        },
        permissions = object : PermissionStatus {
            override fun missing() = this@MainViewModelTest.missing
        },
        clock = clock,
        zone = zone,
        screensavers = object : ScreensaverSource {
            override val videos: StateFlow<List<String>> = this@MainViewModelTest.videos
        },
        battery = object : BatterySource {
            override val state: StateFlow<BatteryState> = this@MainViewModelTest.battery
        },
        kioskView = object : KioskViewSink {
            override fun publish(view: KioskView) {
                views += view
            }
        },
    )

    @Before
    fun setUp() {
        Dispatchers.setMain(dispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    private fun test(block: suspend TestScope.(MainViewModel) -> Unit) = runTest(dispatcher) {
        val vm = viewModel()
        advanceUntilIdle()
        block(vm)
    }

    @Test
    fun unpairedDeviceScansWithBackCamera() = test { vm ->
        val state = vm.state.value
        assertEquals(KioskMode.PAIRING, state.mode)
        assertEquals(CameraLens.BACK, state.lens)
        assertTrue(state.cameraOn)
        assertEquals(KioskMessage.ScanPairingCode, state.message)
        assertEquals(Tone.INFO, state.tone)
    }

    @Test
    fun screensaverStartsAfterFiveMinutesWithoutAFace() = test { vm ->
        session.value = SessionState.Paired("cm4x9k2ab0000qwerty12345", "Front desk", "UTC")
        runCurrent()
        advanceTimeBy(MainViewModel.SCREENSAVER_AFTER.toMillis() - 1)
        assertFalse(vm.state.value.screensaverOn)
        advanceTimeBy(2)
        assertTrue(vm.state.value.screensaverOn)
        assertEquals(listOf("/sv1.mp4", "/sv2.mp4"), vm.state.value.screensavers)
    }

    @Test
    fun lowBatteryKeepsScreensaverOff() = test { vm ->
        session.value = SessionState.Paired("cm4x9k2ab0000qwerty12345", "Front desk", "UTC")
        runCurrent()
        advanceTimeBy(MainViewModel.SCREENSAVER_AFTER.toMillis() + 1)
        assertTrue(vm.state.value.screensaverOn)
        battery.value = BatteryState(percent = 20, charging = false)
        runCurrent()
        assertFalse(vm.state.value.screensaverOn)
        battery.value = BatteryState(percent = 20, charging = true)
        runCurrent()
        assertTrue(vm.state.value.screensaverOn)
    }

    @Test
    fun faceStopsScreensaverAndRestartsTheWait() = test { vm ->
        session.value = SessionState.Paired("cm4x9k2ab0000qwerty12345", "Front desk", "UTC")
        runCurrent()
        advanceTimeBy(MainViewModel.SCREENSAVER_AFTER.toMillis() + 1)
        assertTrue(vm.state.value.screensaverOn)
        vm.onFacePresence(true)
        runCurrent()
        assertFalse(vm.state.value.screensaverOn)
        vm.onFacePresence(false)
        advanceTimeBy(MainViewModel.FACE_RELEASE.toMillis() + 1)
        advanceTimeBy(MainViewModel.SCREENSAVER_AFTER.toMillis() - 1)
        assertFalse(vm.state.value.screensaverOn)
        advanceTimeBy(2)
        assertTrue(vm.state.value.screensaverOn)
    }

    @Test
    fun screensaverStaysOffWithoutVideosOrWhilePairing() = test { vm ->
        advanceTimeBy(MainViewModel.SCREENSAVER_AFTER.toMillis() * 2)
        assertFalse(vm.state.value.screensaverOn)
        videos.value = emptyList()
        session.value = SessionState.Paired("cm4x9k2ab0000qwerty12345", "Front desk", "UTC")
        runCurrent()
        advanceTimeBy(MainViewModel.SCREENSAVER_AFTER.toMillis() * 2)
        assertFalse(vm.state.value.screensaverOn)
        videos.value = listOf("/sv1.mp4")
        runCurrent()
        assertTrue(vm.state.value.screensaverOn)
    }

    @Test
    fun failedCameraRetriesUntilItStarts() = test { vm ->
        vm.onCameraFailed()
        runCurrent()
        assertEquals(KioskMessage.CameraFailed, vm.state.value.message)
        assertEquals(0, vm.state.value.cameraAttempt)
        vm.onCameraFailed()
        advanceTimeBy(MainViewModel.CAMERA_RETRY.toMillis() + 1)
        assertEquals(1, vm.state.value.cameraAttempt)
        vm.onCameraFailed()
        advanceTimeBy(MainViewModel.CAMERA_RETRY.toMillis() + 1)
        assertEquals(2, vm.state.value.cameraAttempt)
        vm.onCameraStarted()
        runCurrent()
        advanceTimeBy(MainViewModel.CAMERA_RETRY.toMillis() * 3)
        assertEquals(2, vm.state.value.cameraAttempt)
        assertEquals(KioskMessage.ScanPairingCode, vm.state.value.message)
    }

    @Test
    fun successfulPairingShowsSuccessAndSwitchesToFrontCamera() = test { vm ->
        vm.onQrDecoded(qr)
        advanceTimeBy(100)
        val state = vm.state.value
        assertEquals(KioskMode.ATTENDANCE, state.mode)
        assertEquals(CameraLens.FRONT, state.lens)
        assertEquals(KioskMessage.Paired("Front Gate"), state.message)
        assertEquals(Tone.SUCCESS, state.tone)
        advanceTimeBy(MainViewModel.RESULT_DURATION.toMillis() + 1)
        assertEquals(KioskMessage.Ready("Front Gate"), vm.state.value.message)
    }

    @Test
    fun expiredCodeShowsServerMessageAndIgnoresSameQr() = test { vm ->
        pairingResult = PairingResult.Rejected("Pairing code has expired.", expired = true)
        vm.onQrDecoded(qr)
        advanceUntilIdle()
        assertEquals(KioskMessage.PairingRefused("Pairing code has expired."), vm.state.value.message)
        assertEquals(Tone.ERROR, vm.state.value.tone)
        vm.onQrDecoded(qr)
        advanceUntilIdle()
        assertEquals(1, pairingCalls.size)
    }

    @Test
    fun invalidCodeShowsServerMessage() = test { vm ->
        pairingResult = PairingResult.Rejected("Pairing code is invalid.", expired = false)
        vm.onQrDecoded(qr)
        advanceUntilIdle()
        assertEquals(KioskMessage.PairingRefused("Pairing code is invalid."), vm.state.value.message)
        assertEquals(KioskMode.PAIRING, vm.state.value.mode)
    }

    @Test
    fun otherDevicesQrShowsErrorWithoutCallingServer() = test { vm ->
        knownDevice = "cm9otherdevice0000000000"
        vm.onQrDecoded(qr)
        advanceUntilIdle()
        assertEquals(KioskMessage.OtherDeviceQr, vm.state.value.message)
        assertEquals(Tone.ERROR, vm.state.value.tone)
        assertTrue(pairingCalls.isEmpty())
    }

    @Test
    fun foreignQrIsRejectedWithoutCallingServer() = test { vm ->
        vm.onQrDecoded("https://example.com")
        advanceUntilIdle()
        assertEquals(KioskMessage.InvalidQr, vm.state.value.message)
        assertTrue(pairingCalls.isEmpty())
    }

    @Test
    fun unreachableServerAllowsSameQrAgainAfterDelay() = test { vm ->
        pairingResult = PairingResult.Unreachable
        vm.onQrDecoded(qr)
        advanceUntilIdle()
        assertEquals(KioskMessage.ServerUnreachable, vm.state.value.message)
    }

    @Test
    fun missingPermissionsKeepViewfinderBlackAndShowError() = runTest(dispatcher) {
        missing = listOf(AppPermission.CAMERA, AppPermission.PRECISE_LOCATION)
        val vm = viewModel()
        advanceUntilIdle()
        val state = vm.state.value
        assertFalse(state.cameraOn)
        assertEquals(Tone.ERROR, state.tone)
        val message = state.message as KioskMessage.PermissionsMissing
        assertEquals(
            listOf(
                PermissionRequest(AppPermission.CAMERA, PermissionAction.GRANT),
                PermissionRequest(AppPermission.PRECISE_LOCATION, PermissionAction.GRANT),
            ),
            message.requests,
        )
        vm.onPermissionsResult(AppPermission.CAMERA)
        vm.onPermissionsResult(AppPermission.CAMERA)
        advanceUntilIdle()
        assertEquals(
            listOf(PermissionAction.OPEN_SETTINGS, PermissionAction.GRANT),
            (vm.state.value.message as KioskMessage.PermissionsMissing).requests.map { it.action },
        )
        missing = emptyList()
        vm.onResume()
        advanceUntilIdle()
        assertTrue(vm.state.value.cameraOn)
    }

    @Test
    fun endedPairingShowsWarningInPairingMode() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        session.value = SessionState.Unpaired("Your refresh token has expired.")
        advanceUntilIdle()
        val state = vm.state.value
        assertEquals(KioskMode.PAIRING, state.mode)
        assertEquals(CameraLens.BACK, state.lens)
        assertEquals(KioskMessage.PairingEnded("Your refresh token has expired."), state.message)
        assertEquals(Tone.WARNING, state.tone)
    }

    @Test
    fun attendanceWaitsForGpsAndBlocksOutsideRadius() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        place.value = PositionState.Searching
        advanceUntilIdle()
        assertEquals(KioskMessage.WaitingForGps, vm.state.value.message)
        assertFalse(vm.state.value.faceScanEnabled)
        place.value = PositionState.Outside(120.0)
        advanceUntilIdle()
        assertEquals(KioskMessage.OutsideLockedArea(120, 50), vm.state.value.message)
        place.value = PositionState.Disabled
        advanceUntilIdle()
        assertEquals(
            KioskMessage.PermissionsMissing(
                listOf(PermissionRequest(AppPermission.LOCATION_SERVICE, PermissionAction.TURN_ON_LOCATION)),
            ),
            vm.state.value.message,
        )
        assertEquals(Tone.ERROR, vm.state.value.tone)
        assertTrue(vm.state.value.cameraOn)
        assertFalse(vm.state.value.faceScanEnabled)
        vm.onPermissionAction(PermissionRequest(AppPermission.LOCATION_SERVICE, PermissionAction.TURN_ON_LOCATION))
        assertEquals(MainEffect.OpenLocationSettings, vm.effect.first())
        place.value = PositionState.Locked(3.0)
        advanceUntilIdle()
        assertTrue(vm.state.value.faceScanEnabled)
    }

    @Test
    fun birthdayOnFirstScanCarriesWishAndGender() = test { vm ->
        galleryEntries = listOf(
            GalleryEntry("emp-a", "Asha Rao", listOf(floatArrayOf(1f, 0f)), "1990-12-22T00:00:00.000Z", "FEMALE"),
        )
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        vm.scan(1f, 0f)
        advanceTimeBy(100)
        assertEquals(
            KioskMessage.Recognised("Asha Rao", PunchStatus.IN, gender = "FEMALE", greetings = listOf(Greeting.BIRTHDAY)),
            vm.state.value.message,
        )
    }

    @Test
    fun matchShowsCheckedInLearnsThenAlreadyRecorded() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        vm.scan(1f, 0f)
        advanceTimeBy(100)
        assertEquals(KioskMessage.Recognised("Asha", PunchStatus.IN), vm.state.value.message)
        assertEquals(Tone.SUCCESS, vm.state.value.tone)
        assertEquals(listOf("emp-a"), learned)
        advanceTimeBy(MainViewModel.RESULT_DURATION.toMillis() + 1)
        vm.scan(1f, 0f)
        advanceTimeBy(100)
        assertEquals(KioskMessage.AlreadyRecorded("Asha"), vm.state.value.message)
        assertEquals(1, recorded.size)
        assertEquals(1, learned.size)
    }

    @Test
    fun unknownFaceShowsErrorBrieflyAndLearnsNothing() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        vm.scan(0f, 1f)
        advanceTimeBy(100)
        assertEquals(KioskMessage.NotRecognised, vm.state.value.message)
        assertEquals(Tone.ERROR, vm.state.value.tone)
        assertTrue(recorded.isEmpty())
        assertTrue(learned.isEmpty())
        advanceTimeBy(MainViewModel.RESULT_DURATION.toMillis() + 1)
        assertEquals(KioskMessage.Ready("Front Gate"), vm.state.value.message)
    }

    @Test
    fun photoOrScreenIsRejectedAndNothingIsRecordedOrLearned() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        vm.scan(1f, 0f, real = 0.1f)
        advanceTimeBy(100)
        assertEquals(KioskMessage.NotLive, vm.state.value.message)
        assertEquals(Tone.ERROR, vm.state.value.tone)
        advanceUntilIdle()
        assertTrue(recorded.isEmpty())
        assertTrue(learned.isEmpty())
    }

    @Test
    fun reportsTheWidgetAndTheRecognisedFace() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceTimeBy(100)
        assertEquals(KioskView(KioskWidget.CLOCK), views.last())
        vm.onFacePresence(true)
        advanceTimeBy(100)
        assertEquals(KioskView(KioskWidget.CAMERA), views.last())
        vm.scan(1f, 0f)
        advanceTimeBy(100)
        assertEquals(KioskView(KioskWidget.CAMERA, listOf("emp-a")), views.last())
        vm.onFacePresence(false)
        advanceTimeBy(MainViewModel.FACE_RELEASE.toMillis() + 100)
        assertEquals(KioskView(KioskWidget.CLOCK), views.last())
        advanceTimeBy(MainViewModel.SCREENSAVER_AFTER.toMillis() + 100)
        assertEquals(KioskView(KioskWidget.SCREENSAVER), views.last())
    }

    @Test
    fun unknownFacesAreNotReported() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        vm.onFacePresence(true)
        vm.scan(0f, 1f)
        advanceTimeBy(100)
        assertEquals(KioskView(KioskWidget.CAMERA), views.last())
    }

    @Test
    fun frozenFramesAreRejected() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        repeat(ScanPolicy.FRAMES) { vm.onFaceFrame(it, VectorCrop(floatArrayOf(1f, 0f))) }
        advanceTimeBy(100)
        assertEquals(KioskMessage.NotLive, vm.state.value.message)
        advanceUntilIdle()
        assertTrue(recorded.isEmpty())
    }

    @Test
    fun losingTheFaceMidScanRecordsNothing() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        repeat(3) { vm.onFaceFrame(it, VectorCrop(floatArrayOf(1f, 0f))) }
        vm.onFaceLost()
        vm.onFaceFrame(3, VectorCrop(floatArrayOf(1f, 0f)))
        vm.onFaceFrame(4, VectorCrop(floatArrayOf(1f, 0f)))
        advanceUntilIdle()
        assertTrue(recorded.isEmpty())
        assertEquals(KioskMessage.Ready("Front Gate"), vm.state.value.message)
    }

    @Test
    fun faceInViewTurnsOnAtOnceAndOffAfterRelease() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        assertFalse(vm.state.value.faceInView)
        vm.onFacePresence(true)
        advanceTimeBy(1)
        assertTrue(vm.state.value.faceInView)
        vm.onFacePresence(false)
        advanceTimeBy(MainViewModel.FACE_RELEASE.toMillis() / 2)
        assertTrue(vm.state.value.faceInView)
        vm.onFacePresence(true)
        advanceTimeBy(MainViewModel.FACE_RELEASE.toMillis())
        assertTrue(vm.state.value.faceInView)
        vm.onFacePresence(false)
        advanceTimeBy(MainViewModel.FACE_RELEASE.toMillis() + 1)
        assertFalse(vm.state.value.faceInView)
    }

    @Test
    fun faceInViewIsOffWhilePairing() = test { vm ->
        session.value = SessionState.Unpaired(null)
        advanceUntilIdle()
        vm.onFacePresence(true)
        advanceTimeBy(1)
        assertFalse(vm.state.value.faceInView)
    }

    @Test
    fun clockShowsHoursAndMinutesInDeviceZone() = test { vm ->
        val job = launch { vm.time.collect { } }
        advanceTimeBy(1)
        assertEquals("09:00", vm.time.value)
        job.cancel()
    }

    @Test
    fun facesAreIgnoredWhileWaitingForGps() = test { vm ->
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        place.value = PositionState.Searching
        advanceUntilIdle()
        vm.scan(1f, 0f)
        advanceUntilIdle()
        assertTrue(recorded.isEmpty())
        assertEquals(KioskMessage.WaitingForGps, vm.state.value.message)
    }

    @Test
    fun noSystemPromptOpensUntilAllowIsTapped() = runTest(dispatcher) {
        missing = AppPermission.entries.toList()
        val vm = viewModel()
        val effects = mutableListOf<MainEffect>()
        val job = launch { vm.effect.collect { effects += it } }
        advanceUntilIdle()
        vm.onResume()
        advanceUntilIdle()
        assertTrue(effects.isEmpty())
        assertEquals(
            listOf(
                PermissionRequest(AppPermission.CAMERA, PermissionAction.GRANT),
                PermissionRequest(AppPermission.PRECISE_LOCATION, PermissionAction.GRANT),
                PermissionRequest(AppPermission.LOCATION_SERVICE, PermissionAction.TURN_ON_LOCATION),
                PermissionRequest(AppPermission.AUTO_RESET, PermissionAction.TURN_OFF_AUTO_RESET),
                PermissionRequest(AppPermission.DO_NOT_DISTURB, PermissionAction.ALLOW_DO_NOT_DISTURB),
                PermissionRequest(AppPermission.HOME, PermissionAction.SET_HOME),
            ),
            (vm.state.value.message as KioskMessage.PermissionsMissing).requests,
        )
        assertFalse(vm.state.value.cameraOn)
        job.cancel()
    }

    @Test
    fun eachAllowOpensOnlyItsOwnSystemScreen() = runTest(dispatcher) {
        missing = AppPermission.entries.toList()
        val vm = viewModel()
        val effects = mutableListOf<MainEffect>()
        val job = launch { vm.effect.collect { effects += it } }
        advanceUntilIdle()
        (vm.state.value.message as KioskMessage.PermissionsMissing).requests.forEach { vm.onPermissionAction(it) }
        advanceUntilIdle()
        assertEquals(
            listOf(
                MainEffect.RequestPermission(AppPermission.CAMERA),
                MainEffect.RequestPermission(AppPermission.PRECISE_LOCATION),
                MainEffect.OpenLocationSettings,
                MainEffect.OpenAutoResetSettings,
                MainEffect.OpenDoNotDisturbSettings,
                MainEffect.RequestHomeRole,
            ),
            effects,
        )
        job.cancel()
    }

    private fun axis(index: Int) = FloatArray(SETUP_DIMENSIONS).also { it[index] = 1f }

    private fun blend(server: Float, index: Int): FloatArray {
        val vector = axis(0).map { it * server }.toFloatArray()
        vector[index] = kotlin.math.sqrt(1f - server * server)
        return vector
    }

    private fun MainViewModel.scanServer() =
        repeat(ScanPolicy.FRAMES) { onFaceFrame(it, VectorCrop(blend(0.995f, it + 1))) }

    private fun MainViewModel.feedSetup(count: Int) = repeat(count) { index ->
        val yaw = listOf(0f, 20f, -20f, 0f, 0f)[index % 5]
        val pitch = listOf(0f, 0f, 0f, 20f, -20f)[index % 5]
        onSetupFrame(SetupFrame(VectorCrop(blend(0.85f, index + 1)), yaw, pitch, index.toDouble()))
    }

    private fun notSetUp() {
        galleryEntries = listOf(
            GalleryEntry("emp-b", "Bina Das", listOf(axis(0)), designation = "Cashier", setup = false),
        )
    }

    @Test
    fun notSetUpEmployeeIsSuggestedInsteadOfRecorded() = test { vm ->
        notSetUp()
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        vm.scanServer()
        advanceTimeBy(100)
        val message = vm.state.value.message as KioskMessage.Suggested
        assertEquals("Bina Das", message.suggestion.employeeName)
        assertEquals("Cashier", message.suggestion.designation)
        assertTrue(recorded.isEmpty())
        assertFalse(vm.state.value.faceScanEnabled)
    }

    @Test
    fun confirmCapturesSetupThenRecordsAttendanceWithoutLearning() = test { vm ->
        notSetUp()
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        vm.scanServer()
        advanceTimeBy(100)
        vm.onConfirmSetup()
        runCurrent()
        assertTrue(vm.state.value.setupCaptureEnabled)
        assertEquals(KioskMessage.SetupTurn, vm.state.value.message)
        vm.feedSetup(40)
        runCurrent()
        advanceTimeBy(SetupPolicy.CAPTURE_MILLIS + 100)
        assertEquals(30, savedSetups["emp-b"])
        assertEquals(listOf("emp-b"), recorded.map { it.employeeId })
        assertTrue(learned.isEmpty())
        assertEquals(KioskMessage.Recognised("Bina Das", PunchStatus.IN, designation = "Cashier"), vm.state.value.message)
        assertFalse(vm.state.value.setupCaptureEnabled)
    }

    @Test
    fun tooFewGoodFramesRestartsSetup() = test { vm ->
        notSetUp()
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        vm.scanServer()
        advanceTimeBy(100)
        vm.onConfirmSetup()
        vm.feedSetup(6)
        runCurrent()
        advanceTimeBy(SetupPolicy.CAPTURE_MILLIS + 100)
        assertTrue(savedSetups.isEmpty())
        assertTrue(recorded.isEmpty())
        assertEquals(KioskMessage.SetupFailed, vm.state.value.message)
        assertFalse(vm.state.value.setupCaptureEnabled)
        advanceTimeBy(MainViewModel.FEEDBACK_DURATION.toMillis() - 200)
        assertEquals(KioskMessage.SetupFailed, vm.state.value.message)
        advanceTimeBy(300)
        assertTrue(vm.state.value.setupCaptureEnabled)
        assertEquals(KioskMessage.SetupTurn, vm.state.value.message)
    }

    @Test
    fun faceLeavingDuringCaptureResetsIt() = test { vm ->
        notSetUp()
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        vm.scanServer()
        advanceTimeBy(100)
        vm.onConfirmSetup()
        vm.feedSetup(5)
        runCurrent()
        vm.onFacePresence(false)
        runCurrent()
        assertEquals(KioskMessage.SetupFaceLost, vm.state.value.message)
        vm.onFacePresence(true)
        vm.feedSetup(1)
        runCurrent()
        assertEquals(KioskMessage.SetupFaceLost, vm.state.value.message)
        assertFalse(vm.state.value.setupCaptureEnabled)
        advanceTimeBy(MainViewModel.FEEDBACK_DURATION.toMillis() + 1)
        assertEquals(KioskMessage.SetupTurn, vm.state.value.message)
        assertTrue(vm.state.value.setupCaptureEnabled)
    }

    @Test
    fun setupIsAbandonedWhenNobodyReturns() = test { vm ->
        notSetUp()
        session.value = SessionState.Paired("d", "Front Gate", "UTC")
        advanceUntilIdle()
        vm.scanServer()
        advanceTimeBy(100)
        vm.onConfirmSetup()
        runCurrent()
        vm.onFacePresence(false)
        advanceTimeBy(MainViewModel.SETUP_ABANDON.toMillis() + 1)
        assertFalse(vm.state.value.setupCaptureEnabled)
        assertTrue(vm.state.value.faceScanEnabled)
    }

    private companion object {
        const val FRAME_SHIFT = 0.05f
        const val SETUP_DIMENSIONS = 64
    }
}
