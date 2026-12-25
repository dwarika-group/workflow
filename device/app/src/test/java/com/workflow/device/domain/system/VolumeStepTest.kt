package com.workflow.device.domain.system

import org.junit.Assert.assertEquals
import org.junit.Test

class VolumeStepTest {
    @Test
    fun raisesToTheNextTen() {
        assertEquals(20, VolumeStep.targetPercent(12, raise = true))
        assertEquals(30, VolumeStep.targetPercent(20, raise = true))
        assertEquals(10, VolumeStep.targetPercent(0, raise = true))
        assertEquals(100, VolumeStep.targetPercent(95, raise = true))
        assertEquals(100, VolumeStep.targetPercent(100, raise = true))
    }

    @Test
    fun lowersToThePreviousTen() {
        assertEquals(10, VolumeStep.targetPercent(12, raise = false))
        assertEquals(10, VolumeStep.targetPercent(20, raise = false))
        assertEquals(0, VolumeStep.targetPercent(5, raise = false))
        assertEquals(0, VolumeStep.targetPercent(0, raise = false))
    }

    @Test
    fun mapsToTheClosestStreamStep() {
        assertEquals(20, VolumeStep.targetIndex(12, 0, 100, raise = true))
        assertEquals(3, VolumeStep.targetIndex(2, 0, 15, raise = true))
        assertEquals(15, VolumeStep.targetIndex(14, 0, 15, raise = true))
        assertEquals(1, VolumeStep.targetIndex(2, 0, 15, raise = false))
        assertEquals(0, VolumeStep.targetIndex(0, 0, 15, raise = false))
    }

    @Test
    fun alwaysMovesAtLeastOneStep() {
        assertEquals(2, VolumeStep.targetIndex(1, 0, 3, raise = true))
        assertEquals(0, VolumeStep.targetIndex(1, 0, 3, raise = false))
    }
}
