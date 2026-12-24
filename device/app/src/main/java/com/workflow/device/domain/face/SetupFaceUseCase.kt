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
        val reals = checked.mapNotNull { it.real }
        val real = reals.takeIf { it.isNotEmpty() }?.average()
        val usable = checked.filter { it.candidate != null && it.real != null && it.real >= SetupPolicy.MIN_FRAME_REAL }
        val anchors = usable.filter { it.server >= threshold }
        val matching = SetupPolicy.sameAs(anchors.mapNotNull { it.candidate }, usable.mapNotNull { it.candidate })
        val consistent = SetupPolicy.consistent(matching)
        val chosen = SetupPolicy.select(consistent)
        log.setup(
            "Face setup for $employeeId: ${frames.size} frames, real ${real?.let { "%.3f".format(it) } ?: "n/a"}, " +
                "${usable.size} usable, ${anchors.size} match the server photo (threshold ${"%.3f".format(threshold)}, " +
                "median ${median(checked.filter { it.candidate != null }.map { it.server })?.let { "%.3f".format(it) } ?: "n/a"}), " +
                "${matching.size} same person, ${consistent.size} consistent, ${chosen.size} chosen ${chosen.groupingBy { it.pose }.eachCount()}",
        )
        if (real == null || real < LivenessPolicy.MIN_REAL_SCORE) return fail("not a real face (real ${real ?: "n/a"})")
        if (anchors.size < frames.size * SetupPolicy.MIN_ANCHOR_SHARE) return fail("only ${anchors.size} of ${frames.size} frames match the server photo")
        if (chosen.size < SetupPolicy.MIN_SAVE) return fail("only ${chosen.size} good frames, ${SetupPolicy.MIN_SAVE} needed")
        store.saveSetup(employeeId, chosen.map { CapturedFace(it.embedding) }, clock.instant())
        return SetupResult.Saved(employeeId, chosen.size)
    }

    private fun check(frame: SetupFrame, server: List<FloatArray>, threshold: Double): Checked {
        val real = liveness.realScore(frame.crop)
        val embedding = encoder.embed(frame.crop) ?: return Checked(null, real, 0.0)
        val score = server.maxOf { MatchFaceUseCase.confidence(embedding, it) }
        return Checked(SetupCandidate(embedding, SetupPolicy.pose(frame.yaw, frame.pitch), frame.quality), real, score)
            .also { if (score < threshold) log.setup("Face setup frame rejected: server photo score ${"%.3f".format(score)}") }
    }

    private fun median(values: List<Double>): Double? {
        if (values.isEmpty()) return null
        val sorted = values.sorted()
        val middle = sorted.size / 2
        return if (sorted.size % 2 == 1) sorted[middle] else (sorted[middle - 1] + sorted[middle]) / 2
    }

    private fun fail(reason: String): SetupResult {
        log.setup("Face setup failed: $reason")
        return SetupResult.Failed(reason)
    }

    private class Checked(val candidate: SetupCandidate?, val real: Float?, val server: Double)
}
