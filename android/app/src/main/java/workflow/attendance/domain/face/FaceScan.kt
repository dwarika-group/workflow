package workflow.attendance.domain.face

import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll

class FaceScan internal constructor(
    scope: CoroutineScope,
    private val gallery: FaceGallery,
    private val encoder: FaceEncoder,
    private val workers: List<CoroutineDispatcher>,
) {
    private val job = Job(scope.coroutineContext[Job])
    private val jobScope = CoroutineScope(scope.coroutineContext + job)
    private val entries = jobScope.async { gallery.entries() }
    private val frames = mutableListOf<Deferred<FrameScore?>>()

    val size: Int get() = synchronized(frames) { frames.size }

    fun add(crop: FaceCrop): Int = synchronized(frames) {
        check(frames.size < workers.size) { "Scan already has ${workers.size} frames" }
        val worker = workers[frames.size]
        frames += jobScope.async(worker) {
            val embedding = encoder.embed(crop) ?: return@async null
            MatchFaceUseCase.score(CapturedFace(embedding, crop), entries.await())
        }
        frames.size
    }

    suspend fun result(): MatchResult {
        val pending = synchronized(frames) { frames.toList() }
        return try {
            MatchFaceUseCase.decide(pending.awaitAll())
        } finally {
            job.cancel()
        }
    }

    fun cancel() {
        job.cancel()
    }
}
