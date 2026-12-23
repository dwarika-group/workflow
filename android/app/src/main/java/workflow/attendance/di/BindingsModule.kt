package workflow.attendance.di

import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import workflow.attendance.data.face.FaceAnalyzerFactory
import workflow.attendance.data.face.FaceEmbedder
import workflow.attendance.data.face.FaceLiveness
import workflow.attendance.data.face.MlKitFaceAnalyzerFactory
import workflow.attendance.data.local.secure.DeviceCredentials
import workflow.attendance.data.local.secure.SecureStore
import workflow.attendance.data.location.DevicePositionMonitor
import workflow.attendance.data.remote.auth.TokenProvider
import workflow.attendance.data.repository.DeviceRepository
import workflow.attendance.data.repository.FaceRepository
import workflow.attendance.data.repository.PunchRepository
import workflow.attendance.data.repository.ScreensaverRepository
import workflow.attendance.data.scan.MlKitQrAnalyzerFactory
import workflow.attendance.data.scan.QrAnalyzerFactory
import workflow.attendance.data.system.AndroidPermissionStatus
import workflow.attendance.domain.attendance.DeviceZone
import workflow.attendance.domain.attendance.PunchLedger
import workflow.attendance.domain.face.FaceEncoder
import workflow.attendance.domain.face.FaceGallery
import workflow.attendance.domain.face.LivenessCheck
import workflow.attendance.domain.location.PositionMonitor
import workflow.attendance.domain.pairing.DevicePairing
import workflow.attendance.domain.screensaver.ScreensaverSource
import workflow.attendance.domain.session.SessionSource
import workflow.attendance.domain.system.PermissionStatus

@Module
@InstallIn(SingletonComponent::class)
abstract class BindingsModule {
    @Binds abstract fun credentials(store: SecureStore): DeviceCredentials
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
    @Binds abstract fun encoder(embedder: FaceEmbedder): FaceEncoder
    @Binds abstract fun liveness(model: FaceLiveness): LivenessCheck
    @Binds abstract fun screensavers(repository: ScreensaverRepository): ScreensaverSource
}
