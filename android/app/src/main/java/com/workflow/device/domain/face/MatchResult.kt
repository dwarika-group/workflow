package com.workflow.device.domain.face

sealed interface MatchResult {
    data class Match(
        val employeeId: String,
        val employeeName: String,
        val confidence: Double,
        val face: CapturedFace,
        val birthDate: String? = null,
        val gender: String? = null,
    ) : MatchResult

    data class NoMatch(val bestConfidence: Double?) : MatchResult

    data class NotLive(val realScore: Double?, val stillness: Double?) : MatchResult
}
