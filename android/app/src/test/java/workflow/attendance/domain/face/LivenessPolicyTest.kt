package workflow.attendance.domain.face

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.cos
import kotlin.math.sin

class LivenessPolicyTest {
    private fun vector(angle: Double) = floatArrayOf(cos(angle).toFloat(), sin(angle).toFloat())

    private val moving = List(ScanPolicy.FRAMES) { vector(it * 0.05) }

    @Test
    fun realMovingFaceIsLive() {
        assertTrue(LivenessPolicy.isLive(List(ScanPolicy.FRAMES) { 0.9f }, moving))
    }

    @Test
    fun lowRealScoreIsNotLive() {
        assertFalse(LivenessPolicy.isLive(List(ScanPolicy.FRAMES) { 0.2f }, moving))
    }

    @Test
    fun averageDecidesAcrossFrames() {
        assertTrue(LivenessPolicy.isLive(listOf(0.9f, 0.9f, 0.9f, 0.2f, 0.2f), moving))
        assertFalse(LivenessPolicy.isLive(listOf(0.2f, 0.2f, 0.2f, 0.9f, 0.9f), moving))
    }

    @Test
    fun identicalFramesAreNotLive() {
        assertFalse(LivenessPolicy.isLive(List(ScanPolicy.FRAMES) { 0.99f }, List(ScanPolicy.FRAMES) { vector(0.0) }))
    }

    @Test
    fun missingScoresFailClosed() {
        assertFalse(LivenessPolicy.isLive(List(ScanPolicy.FRAMES) { null }, moving))
        assertTrue(LivenessPolicy.isLive(listOf(null, 0.9f, null, 0.9f, 0.9f), moving))
    }
}
