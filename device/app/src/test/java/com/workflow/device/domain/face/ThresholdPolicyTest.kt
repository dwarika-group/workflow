package com.workflow.device.domain.face

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ThresholdPolicyTest {
    @Test
    fun onePhotoNeedsSeventy() {
        assertEquals(0.70, ThresholdPolicy.threshold(1), 1e-9)
    }

    @Test
    fun hundredPhotosNeedNinety() {
        assertEquals(0.90, ThresholdPolicy.threshold(100), 1e-9)
    }

    @Test
    fun risesFastFirstThenFlattens() {
        assertEquals(0.80, ThresholdPolicy.threshold(10), 1e-9)
        assertEquals(0.70 + 0.20 * Math.log(50.0) / Math.log(100.0), ThresholdPolicy.threshold(50), 1e-9)
        val early = ThresholdPolicy.threshold(10) - ThresholdPolicy.threshold(1)
        val late = ThresholdPolicy.threshold(100) - ThresholdPolicy.threshold(91)
        assertTrue(early > late * 10)
    }

    @Test
    fun clampsOutOfRangeCounts() {
        assertEquals(0.70, ThresholdPolicy.threshold(0), 1e-9)
        assertEquals(0.90, ThresholdPolicy.threshold(250), 1e-9)
    }

    @Test
    fun learningNeedsFiveMoreButNeverAboveNinetyFive() {
        assertEquals(0.75, ThresholdPolicy.learnThreshold(1), 1e-9)
        assertEquals(0.95, ThresholdPolicy.learnThreshold(100), 1e-9)
    }
}
