package com.workflow.device.di

import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import com.workflow.device.data.face.FaceAnalyzerFactory
import com.workflow.device.data.face.FaceEmbedder
import com.workflow.device.data.face.FaceLiveness
import com.workflow.device.data.log.AppScanLog
import com.workflow.device.data.face.MlKitFaceAnalyzerFactory
import com.workflow.device.data.local.secure.DeviceCredentials
import com.workflow.device.data.local.secure.SecureStore
import com.workflow.device.data.location.DevicePositionMonitor
import com.workflow.device.data.remote.auth.TokenProvider
import com.workflow.device.data.repository.DeviceRepository
import com.workflow.device.data.repository.FaceRepository
import com.workflow.device.data.repository.PunchRepository
import com.workflow.device.data.repository.ScreensaverRepository
import com.workflow.device.data.scan.MlKitQrAnalyzerFactory
import com.workflow.device.data.scan.QrAnalyzerFactory
import com.workflow.device.data.system.AndroidPermissionStatus
import com.workflow.device.data.system.BatteryMonitor
import com.workflow.device.data.system.KioskViewState
import com.workflow.device.domain.attendance.DeviceZone
import com.workflow.device.domain.attendance.PunchLedger
import com.workflow.device.domain.face.FaceEncoder
import com.workflow.device.domain.face.AvatarSource
import com.workflow.device.domain.face.FaceGallery
import com.workflow.device.domain.face.FaceSetupStore
import com.workflow.device.domain.face.LivenessCheck
import com.workflow.device.domain.face.ScanLog
import com.workflow.device.domain.location.PositionMonitor
import com.workflow.device.domain.pairing.DevicePairing
import com.workflow.device.domain.screensaver.ScreensaverSource
import com.workflow.device.domain.session.SessionSource
import com.workflow.device.domain.system.BatterySource
import com.workflow.device.domain.system.KioskViewSink
import com.workflow.device.domain.system.PermissionStatus

@Module
@InstallIn(SingletonComponent::class)
abstract class BindingsModule {
    @Binds abstract fun credentials(store: SecureStore): DeviceCredentials
    @Binds abstract fun scanLog(log: AppScanLog): ScanLog
    @Binds abstract fun pairing(repository: DeviceRepository): DevicePairing
    @Binds abstract fun zone(repository: DeviceRepository): DeviceZone
    @Binds abstract fun session(repository: DeviceRepository): SessionSource
    @Binds abstract fun tokens(repository: DeviceRepository): TokenProvider
    @Binds abstract fun ledger(repository: PunchRepository): PunchLedger
    @Binds abstract fun position(monitor: DevicePositionMonitor): PositionMonitor
    @Binds abstract fun permissions(status: AndroidPermissionStatus): PermissionStatus
    @Binds abstract fun qrAnalyzers(factory: MlKitQrAnalyzerFactory): QrAnalyzerFactory
    @Binds abstract fun faceAnalyzers(factory: MlKitFaceAnalyzerFactory): FaceAnalyzerFactory
    @Binds abstract fun gallery(repository: FaceRepository): FaceGallery
    @Binds abstract fun setupStore(repository: FaceRepository): FaceSetupStore
    @Binds abstract fun avatars(repository: FaceRepository): AvatarSource
    @Binds abstract fun encoder(embedder: FaceEmbedder): FaceEncoder
    @Binds abstract fun liveness(model: FaceLiveness): LivenessCheck
    @Binds abstract fun screensavers(repository: ScreensaverRepository): ScreensaverSource
    @Binds abstract fun kioskView(state: KioskViewState): KioskViewSink
    @Binds abstract fun battery(monitor: BatteryMonitor): BatterySource
}
