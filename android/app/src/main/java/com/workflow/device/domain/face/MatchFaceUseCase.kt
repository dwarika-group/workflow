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
) {
    fun start(scope: CoroutineScope): FaceScan = FaceScan(scope, gallery, encoder, liveness, workers)

    companion object {
        fun score(face: CapturedFace, entries: List<GalleryEntry>): FrameScore? {
            var best: FrameScore? = null
            entries.forEach { entry ->
                val confidence = entry.embeddings.maxOfOrNull { confidence(face.embedding, it) } ?: return@forEach
                if (best == null || confidence > best!!.confidence) best = FrameScore(face, entry, confidence)
            }
            return best
        }

        fun decide(scores: List<FrameScore?>): MatchResult {
            val best = scores.filterNotNull().maxByOrNull { it.confidence } ?: return MatchResult.NoMatch(null)
            val threshold = ThresholdPolicy.threshold(best.entry.embeddings.size)
            if (best.confidence < threshold) return MatchResult.NoMatch(best.confidence)
            return MatchResult.Match(
                best.entry.employeeId,
                best.entry.employeeName,
                best.confidence,
                best.face,
                best.entry.birthDate,
                best.entry.gender,
            )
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
