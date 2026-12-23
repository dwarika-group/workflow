package workflow.attendance

import android.app.Application
import dagger.hilt.android.HiltAndroidApp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import workflow.attendance.data.face.FaceEmbedder
import workflow.attendance.data.face.FaceLiveness
import workflow.attendance.data.log.AppLog
import workflow.attendance.di.ApplicationScope
import javax.inject.Inject

@HiltAndroidApp
class AttendanceApplication : Application() {
    @Inject lateinit var embedder: FaceEmbedder

    @Inject lateinit var liveness: FaceLiveness

    @Inject @ApplicationScope lateinit var scope: CoroutineScope

    override fun onCreate() {
        super.onCreate()
        scope.launch(Dispatchers.IO) {
            runCatching { embedder.warmUp() }.onFailure { AppLog.warn("Face model could not be loaded", it) }
            runCatching { liveness.warmUp() }.onFailure { AppLog.warn("Liveness model could not be loaded", it) }
        }
    }
}
