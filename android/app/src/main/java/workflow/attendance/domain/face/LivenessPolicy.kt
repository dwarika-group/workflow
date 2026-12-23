package workflow.attendance.domain.face

object LivenessPolicy {
    const val MIN_REAL_SCORE = 0.5
    const val MAX_STILLNESS = 0.9995

    fun realScore(scores: List<Float?>): Double? = scores.filterNotNull().takeIf { it.isNotEmpty() }?.average()

    fun stillness(embeddings: List<FloatArray>): Double? =
        embeddings.zipWithNext { a, b -> MatchFaceUseCase.cosine(a, b) }.minOrNull()

    fun isLive(scores: List<Float?>, embeddings: List<FloatArray>): Boolean {
        val real = realScore(scores) ?: return false
        if (real < MIN_REAL_SCORE) return false
        val still = stillness(embeddings) ?: return true
        return still < MAX_STILLNESS
    }
}
