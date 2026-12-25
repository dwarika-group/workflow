package com.workflow.device.domain.face

import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import javax.inject.Inject
import kotlin.math.sqrt

class MatchFaceUseCase @Inject constructor(
    private val gallery: FaceGallery,
    private val encoder: FaceEncoder,
    private val liveness: LivenessCheck,
    @FaceWorkers private val workers: List<@JvmSuppressWildcards CoroutineDispatcher>,
    private val log: ScanLog = ScanLog.None,
) {
    fun start(scope: CoroutineScope): FaceScan = FaceScan(scope, gallery, encoder, liveness, workers, log)

    companion object {
        fun score(face: CapturedFace, entries: List<GalleryEntry>): FrameScore? = scoreRanking(face, rank(face, entries))

        fun scoreRanking(face: CapturedFace, ranking: List<EmployeeScore>): FrameScore? {
            val best = ranking.firstOrNull() ?: return null
            return FrameScore(face, best.entry, best.confidence, ranking.getOrNull(1)?.confidence)
        }

        fun rank(face: CapturedFace, entries: List<GalleryEntry>): List<EmployeeScore> = entries
            .filter { it.embeddings.isNotEmpty() }
            .map { entry -> EmployeeScore(entry, entry.embeddings.map { confidence(face.embedding, it) }) }
            .sortedByDescending { it.confidence }

        fun decide(scores: List<FrameScore?>): MatchResult {
            val scored = scores.filterNotNull()
            if (scored.isEmpty()) return MatchResult.NoMatch(null)
            val frames = scored.groupBy { it.entry.employeeId }.values
                .maxWith(compareBy<List<FrameScore>> { it.size }.thenBy { group -> group.maxOf { it.confidence } })
            val best = frames.maxBy { it.confidence }
            if (frames.size * 2 <= scored.size) return MatchResult.NoMatch(best.confidence)
            val confidence = median(frames.map { it.confidence })
            val threshold = ThresholdPolicy.threshold(best.entry.embeddings.size)
            if (confidence < threshold) return MatchResult.NoMatch(confidence)
            val margin = median(frames.map { it.confidence - (it.runnerUp ?: 0.0) })
            if (margin < ThresholdPolicy.MIN_MARGIN) return MatchResult.NoMatch(confidence)
            return MatchResult.Match(
                best.entry.employeeId,
                best.entry.employeeName,
                confidence,
                best.face,
                best.entry.birthDate,
                best.entry.gender,
                best.entry.designation,
                learnable = frames.size == scored.size && confidence >= ThresholdPolicy.learnThreshold(best.entry.embeddings.size),
            )
        }

        private fun median(values: List<Double>): Double {
            val sorted = values.sorted()
            val middle = sorted.size / 2
            return if (sorted.size % 2 == 1) sorted[middle] else (sorted[middle - 1] + sorted[middle]) / 2
        }

        fun confidence(a: FloatArray, b: FloatArray): Double = cosine(a, b).coerceIn(0.0, 1.0)

        fun cosine(a: FloatArray, b: FloatArray): Double {
            if (a.size != b.size || a.isEmpty()) return -1.0
            var dot = 0.0
            var normA = 0.0
            var normB = 0.0
            for (i in a.indices) {
                dot += a[i] * b[i]
                normA += a[i] * a[i]
                normB += b[i] * b[i]
            }
            if (normA == 0.0 || normB == 0.0) return -1.0
            return dot / (sqrt(normA) * sqrt(normB))
        }
    }
}
