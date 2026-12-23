package com.workflow.device.data.log

import com.workflow.device.domain.face.EmployeeScore
import com.workflow.device.domain.face.FrameScore
import com.workflow.device.domain.face.MatchResult
import com.workflow.device.domain.face.ScanLog
import com.workflow.device.domain.face.ThresholdPolicy
import java.util.Locale
import javax.inject.Inject

class AppScanLog @Inject constructor() : ScanLog {
    override fun frame(index: Int, real: Float?, ranking: List<EmployeeScore>?) {
        val liveness = real?.let { "real ${format(it.toDouble())}" } ?: "real n/a"
        if (ranking == null) {
            AppLog.info("Face frame ${index + 1}: $liveness, no face embedding")
            return
        }
        if (ranking.isEmpty()) {
            AppLog.info("Face frame ${index + 1}: $liveness, no employees with photos")
            return
        }
        AppLog.info("Face frame ${index + 1}: $liveness, ${ranking.size} employees compared")
        ranking.take(TOP_EMPLOYEES).forEachIndexed { rank, score ->
            val best = score.photos.indexOf(score.confidence) + 1
            AppLog.info(
                "  #${rank + 1} ${score.entry.employeeName} (${score.entry.employeeId}): best ${format(score.confidence)} " +
                    "on photo $best of ${score.photos.size}, threshold ${format(ThresholdPolicy.threshold(score.photos.size))}, " +
                    "photos [${score.photos.joinToString(", ") { format(it) }}]",
            )
        }
    }

    override fun result(scores: List<FrameScore?>, result: MatchResult) {
        val scored = scores.filterNotNull()
        val votes = scored.groupBy { it.entry.employeeName }
            .entries
            .sortedByDescending { it.value.size }
            .joinToString(", ") { (name, frames) ->
                "$name ${frames.size}/${scored.size} [${frames.joinToString(", ") { format(it.confidence) }}]"
            }
        val margins = scored.joinToString(", ") { format(it.confidence - (it.runnerUp ?: 0.0)) }
        AppLog.info("Face votes: ${votes.ifEmpty { "none" }}; lead over runner-up per frame [$margins]")
        AppLog.info(
            when (result) {
                is MatchResult.Match -> "Face result: MATCH ${result.employeeName} (${result.employeeId}), " +
                    "median ${format(result.confidence)}, learn ${if (result.learnable) "yes" else "no"}"
                is MatchResult.NoMatch -> "Face result: NO MATCH, median ${result.bestConfidence?.let(::format) ?: "n/a"} " +
                    "(needs majority, threshold and lead of ${format(ThresholdPolicy.MIN_MARGIN)})"
                is MatchResult.Suggested -> "Face result: SUGGEST ${result.employeeName} (${result.employeeId}) for setup, " +
                    "median ${format(result.confidence)}"
                is MatchResult.NotLive -> "Face result: NOT LIVE, real ${result.realScore?.let(::format) ?: "n/a"}, " +
                    "stillness ${result.stillness?.let { String.format(Locale.US, "%.5f", it) } ?: "n/a"}"
            },
        )
    }

    override fun setup(message: String) {
        AppLog.info(message)
    }

    private fun format(value: Double) = String.format(Locale.US, "%.3f", value)

    private companion object {
        const val TOP_EMPLOYEES = 3
    }
}
