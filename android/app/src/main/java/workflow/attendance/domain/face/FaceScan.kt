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
    private val liveness: LivenessCheck,
    private val workers: List<CoroutineDispatcher>,
) {
    private val job = Job(scope.coroutineContext[Job])
    private val jobScope = CoroutineScope(scope.coroutineContext + job)
    private val entries = jobScope.async { gallery.entries() }
    private val frames = mutableListOf<Deferred<Frame>>()

    val size: Int get() = synchronized(frames) { frames.size }

    fun add(crop: FaceCrop): Int = synchronized(frames) {
        check(frames.size < workers.size) { "Scan already has ${workers.size} frames" }
        val worker = workers[frames.size]
        frames += jobScope.async(worker) {
            val real = liveness.realScore(crop)
            val embedding = encoder.embed(crop) ?: return@async Frame(null, null, real)
            Frame(embedding, MatchFaceUseCase.score(CapturedFace(embedding), entries.await()), real)
        }
        frames.size
    }

    suspend fun result(): MatchResult {
        val pending = synchronized(frames) { frames.toList() }
        return try {
            val results = pending.awaitAll()
            val reals = results.map { it.real }
            val embeddings = results.mapNotNull { it.embedding }
            if (!LivenessPolicy.isLive(reals, embeddings)) {
                return MatchResult.NotLive(LivenessPolicy.realScore(reals), LivenessPolicy.stillness(embeddings))
            }
            MatchFaceUseCase.decide(results.map { it.score })
        } finally {
            job.cancel()
        }
    }

    fun cancel() {
        job.cancel()
    }

    private class Frame(val embedding: FloatArray?, val score: FrameScore?, val real: Float?)
}
