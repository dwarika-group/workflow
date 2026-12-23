package workflow.attendance.domain.face

import java.time.Clock
import javax.inject.Inject

class LearnFaceUseCase @Inject constructor(
    private val gallery: FaceGallery,
    private val clock: Clock,
) {
    suspend operator fun invoke(employeeId: String, face: CapturedFace) {
        gallery.addLearned(employeeId, face, clock.instant())
    }
}
