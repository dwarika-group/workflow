package com.workflow.device.domain.face

import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import java.time.Clock
import java.time.Instant
import javax.inject.Inject

interface FaceSetupStore {
    suspend fun saveSetup(employeeId: String, faces: List<CapturedFace>, at: Instant)
}

sealed interface SetupResult {
    data class Saved(val employeeId: String, val kept: Int) : SetupResult
    data class Failed(val reason: String) : SetupResult
}

class SetupFaceUseCase @Inject constructor(
    private val gallery: FaceGallery,
    private val store: FaceSetupStore,
    private val encoder: FaceEncoder,
    private val liveness: LivenessCheck,
    private val clock: Clock,
    @FaceWorkers private val workers: List<@JvmSuppressWildcards CoroutineDispatcher>,
    private val log: ScanLog = ScanLog.None,
) {
    suspend operator fun invoke(employeeId: String, frames: List<SetupFrame>): SetupResult {
        val server = gallery.entries().firstOrNull { it.employeeId == employeeId }?.embeddings.orEmpty()
        if (server.isEmpty()) return fail("no server photo for $employeeId")
        val threshold = ThresholdPolicy.threshold(GalleryPolicy.SERVER_PHOTOS)
        val checked = coroutineScope {
            frames.withIndex().groupBy { it.index % workers.size }.map { (slot, group) ->
                async {
                    withContext(workers[slot]) {
                        group.map { (_, frame) -> check(frame, server, threshold) }
                    }
                }
            }.awaitAll().flatten()
        }
        val live = checked.count { it.live }
        val matching = checked.filter { it.live && it.candidate != null && it.server >= threshold }
        val consistent = SetupPolicy.consistent(matching.mapNotNull { it.candidate })
        val chosen = SetupPolicy.select(consistent)
        log.setup(
            "Face setup for $employeeId: ${frames.size} frames, $live live, ${matching.size} match the server photo " +
                "(threshold ${"%.3f".format(threshold)}), ${consistent.size} consistent, ${chosen.size} chosen " +
                "${chosen.groupingBy { it.pose }.eachCount()}",
        )
        if (chosen.size < SetupPolicy.KEEP) return fail("only ${chosen.size} of ${SetupPolicy.KEEP} good frames")
        store.saveSetup(employeeId, chosen.map { CapturedFace(it.embedding) }, clock.instant())
        return SetupResult.Saved(employeeId, chosen.size)
    }

    private fun check(frame: SetupFrame, server: List<FloatArray>, threshold: Double): Checked {
        val real = liveness.realScore(frame.crop)
        val embedding = encoder.embed(frame.crop) ?: return Checked(null, real.isLive(), 0.0)
        val score = server.maxOf { MatchFaceUseCase.confidence(embedding, it) }
        return Checked(
            SetupCandidate(embedding, SetupPolicy.pose(frame.yaw, frame.pitch), frame.quality),
            real.isLive(),
            score,
        ).also { if (score < threshold) log.setup("Face setup frame rejected: server photo score ${"%.3f".format(score)}") }
    }

    private fun Float?.isLive() = this != null && this >= LivenessPolicy.MIN_REAL_SCORE

    private fun fail(reason: String): SetupResult {
        log.setup("Face setup failed: $reason")
        return SetupResult.Failed(reason)
    }

    private class Checked(val candidate: SetupCandidate?, val live: Boolean, val server: Double)
}
