package com.workflow.device.domain.face

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.sqrt

class SetupPolicyTest {
    private fun blend(server: Float, index: Int): FloatArray {
        val vector = FloatArray(DIMENSIONS)
        vector[0] = server
        vector[index] = sqrt(1f - server * server)
        return vector
    }

    private fun candidate(index: Int, pose: HeadPose, quality: Double = index.toDouble()) =
        SetupCandidate(blend(0.85f, index), pose, quality)

    @Test
    fun headAnglesMapToPoses() {
        assertEquals(HeadPose.STRAIGHT, SetupPolicy.pose(3f, -4f))
        assertEquals(HeadPose.LEFT, SetupPolicy.pose(20f, 5f))
        assertEquals(HeadPose.RIGHT, SetupPolicy.pose(-20f, 5f))
        assertEquals(HeadPose.UP, SetupPolicy.pose(4f, 18f))
        assertEquals(HeadPose.DOWN, SetupPolicy.pose(4f, -18f))
    }

    @Test
    fun keepsThirtySpreadAcrossPoses() {
        val candidates = (1..60).map { candidate(it, HeadPose.entries[it % 5]) }
        val chosen = SetupPolicy.select(candidates)
        assertEquals(SetupPolicy.KEEP, chosen.size)
        assertEquals(HeadPose.entries.associateWith { 6 }, chosen.groupingBy { it.pose }.eachCount())
    }

    @Test
    fun prefersTheSharpestFramesOfEachPose() {
        val candidates = (1..60).map { candidate(it, HeadPose.STRAIGHT) }
        val chosen = SetupPolicy.select(candidates)
        assertEquals((60 downTo 31).toList(), chosen.map { it.quality.toInt() })
    }

    @Test
    fun skipsNearDuplicates() {
        val same = blend(0.85f, 1)
        val candidates = List(40) { SetupCandidate(same, HeadPose.STRAIGHT, it.toDouble()) }
        assertEquals(1, SetupPolicy.select(candidates).size)
    }

    @Test
    fun dropsFramesThatDoNotMatchTheOthers() {
        val good = (1..10).map { candidate(it, HeadPose.STRAIGHT) }
        val stranger = SetupCandidate(FloatArray(DIMENSIONS).also { it[50] = 1f }, HeadPose.STRAIGHT, 99.0)
        val kept = SetupPolicy.consistent(good + stranger)
        assertEquals(10, kept.size)
        assertTrue(stranger !in kept)
    }

    private companion object {
        const val DIMENSIONS = 64
    }
}
