package com.workflow.device.domain.face

import kotlin.math.abs

enum class HeadPose {
    STRAIGHT,
    LEFT,
    RIGHT,
    UP,
    DOWN,
}

data class SetupFrame(
    val crop: FaceCrop,
    val yaw: Float,
    val pitch: Float,
    val quality: Double,
)

class SetupCandidate(
    val embedding: FloatArray,
    val pose: HeadPose,
    val quality: Double,
)

object SetupPolicy {
    const val CAPTURE_MILLIS = 5_000L
    const val MAX_FRAMES = 150
    const val KEEP = GalleryPolicy.SETUP_PHOTOS
    const val MIN_CONSISTENCY = 0.70
    const val MIN_SAME_PERSON = 0.70
    const val MIN_FRAME_REAL = 0.3f
    const val MIN_ANCHOR_SHARE = 0.3
    const val MIN_SAVE = 20
    const val MAX_DUPLICATE = 0.98
    const val TURN_DEGREES = 10f
    const val MAX_HEAD_ANGLE = 35f

    fun pose(yaw: Float, pitch: Float): HeadPose = when {
        abs(yaw) < TURN_DEGREES && abs(pitch) < TURN_DEGREES -> HeadPose.STRAIGHT
        abs(yaw) >= abs(pitch) -> if (yaw > 0) HeadPose.LEFT else HeadPose.RIGHT
        else -> if (pitch > 0) HeadPose.UP else HeadPose.DOWN
    }

    fun sameAs(anchors: List<SetupCandidate>, candidates: List<SetupCandidate>): List<SetupCandidate> =
        if (anchors.isEmpty()) {
            emptyList()
        } else {
            candidates.filter { candidate ->
                candidate in anchors ||
                    median(anchors.map { MatchFaceUseCase.confidence(candidate.embedding, it.embedding) }) >= MIN_SAME_PERSON
            }
        }

    fun consistent(candidates: List<SetupCandidate>): List<SetupCandidate> = candidates.filter { candidate ->
        val others = candidates.filter { it !== candidate }.map { MatchFaceUseCase.confidence(candidate.embedding, it.embedding) }
        others.isEmpty() || median(others) >= MIN_CONSISTENCY
    }

    fun select(candidates: List<SetupCandidate>): List<SetupCandidate> {
        val queues = HeadPose.entries.associateWith { pose ->
            candidates.filter { it.pose == pose }.sortedByDescending { it.quality }.toMutableList()
        }
        val chosen = mutableListOf<SetupCandidate>()
        while (chosen.size < KEEP && queues.values.any { it.isNotEmpty() }) {
            HeadPose.entries.forEach { pose ->
                if (chosen.size >= KEEP) return@forEach
                val queue = queues.getValue(pose)
                while (queue.isNotEmpty()) {
                    val next = queue.removeAt(0)
                    if (chosen.none { MatchFaceUseCase.confidence(it.embedding, next.embedding) > MAX_DUPLICATE }) {
                        chosen += next
                        break
                    }
                }
            }
        }
        return chosen
    }

    private fun median(values: List<Double>): Double {
        val sorted = values.sorted()
        val middle = sorted.size / 2
        return if (sorted.size % 2 == 1) sorted[middle] else (sorted[middle - 1] + sorted[middle]) / 2
    }
}
