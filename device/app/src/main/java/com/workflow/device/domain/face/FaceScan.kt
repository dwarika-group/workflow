package com.workflow.device.domain.face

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
    private val log: ScanLog = ScanLog.None,
) {
    private val job = Job(scope.coroutineContext[Job])
    private val jobScope = CoroutineScope(scope.coroutineContext + job)
    private val entries = jobScope.async { gallery.entries() }
    private val frames = mutableListOf<Deferred<Frame>>()

    val size: Int get() = synchronized(frames) { frames.size }

    fun add(crop: FaceCrop): Int = synchronized(frames) {
        check(frames.size < workers.size) { "Scan already has ${workers.size} frames" }
        val index = frames.size
        val worker = workers[index]
        frames += jobScope.async(worker) {
            val real = liveness.realScore(crop)
            val embedding = encoder.embed(crop)
            if (embedding == null) {
                log.frame(index, real, null)
                return@async Frame(null, null, emptyList(), real)
            }
            val face = CapturedFace(embedding)
            val ranking = MatchFaceUseCase.rank(face, entries.await())
            log.frame(index, real, ranking)
            Frame(embedding, face, ranking, real)
        }
        frames.size
    }

    suspend fun result(): MatchResult {
        val pending = synchronized(frames) { frames.toList() }
        return try {
            val results = pending.awaitAll()
            val reals = results.map { it.real }
            val embeddings = results.mapNotNull { it.embedding }
            val enrolled = results.map { frame -> frame.face?.let { MatchFaceUseCase.scoreRanking(it, frame.ranking.filter { score -> score.entry.setup }) } }
            if (!LivenessPolicy.isLive(reals, embeddings)) {
                val outcome = MatchResult.NotLive(LivenessPolicy.realScore(reals), LivenessPolicy.stillness(embeddings))
                log.result(enrolled, outcome)
                return outcome
            }
            val matched = MatchFaceUseCase.decide(enrolled)
            log.result(enrolled, matched)
            if (matched is MatchResult.Match) return matched
            val pending = results.map { frame -> frame.face?.let { MatchFaceUseCase.scoreRanking(it, frame.ranking.filter { score -> !score.entry.setup }) } }
            val suggested = when (val candidate = MatchFaceUseCase.decide(pending)) {
                is MatchResult.Match -> MatchResult.Suggested(
                    candidate.employeeId,
                    candidate.employeeName,
                    pending.firstNotNullOfOrNull { it?.entry?.takeIf { entry -> entry.employeeId == candidate.employeeId } }?.designation,
                    candidate.confidence,
                    candidate.birthDate,
                    candidate.gender,
                )
                else -> matched
            }
            if (pending.any { it != null }) log.result(pending, suggested)
            suggested
        } finally {
            job.cancel()
        }
    }

    fun cancel() {
        job.cancel()
    }

    private class Frame(
        val embedding: FloatArray?,
        val face: CapturedFace?,
        val ranking: List<EmployeeScore>,
        val real: Float?,
    )
}
