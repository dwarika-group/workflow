package com.workflow.device.domain.face

import org.junit.Assert.assertEquals
import org.junit.Test

class ThresholdPolicyTest {
    @Test
    fun onePhotoIsFiftyPercent() {
        assertEquals(0.50, ThresholdPolicy.threshold(1), 1e-9)
    }

    @Test
    fun hundredPhotosIsSeventyFivePercent() {
        assertEquals(0.75, ThresholdPolicy.threshold(100), 1e-9)
    }

    @Test
    fun growsLinearlyBetween() {
        assertEquals(0.50 + 0.25 * 49 / 99, ThresholdPolicy.threshold(50), 1e-9)
    }

    @Test
    fun clampsOutOfRangeCounts() {
        assertEquals(0.50, ThresholdPolicy.threshold(0), 1e-9)
        assertEquals(0.75, ThresholdPolicy.threshold(250), 1e-9)
    }
}
