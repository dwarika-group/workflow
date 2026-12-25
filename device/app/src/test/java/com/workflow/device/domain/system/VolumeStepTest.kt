package com.workflow.device.domain.system

import org.junit.Assert.assertEquals
import org.junit.Test

class VolumeStepTest {
    @Test
    fun raisesToTheNextTen() {
        assertEquals(20, VolumeStep.targetPercent(12, raise = true))
        assertEquals(30, VolumeStep.targetPercent(20, raise = true))
        assertEquals(20, VolumeStep.targetPercent(10, raise = true))
        assertEquals(10, VolumeStep.targetPercent(0, raise = true))
        assertEquals(100, VolumeStep.targetPercent(95, raise = true))
        assertEquals(100, VolumeStep.targetPercent(100, raise = true))
    }

    @Test
    fun lowersToThePreviousTen() {
        assertEquals(0, VolumeStep.targetPercent(12, raise = false))
        assertEquals(10, VolumeStep.targetPercent(20, raise = false))
        assertEquals(80, VolumeStep.targetPercent(93, raise = false))
        assertEquals(0, VolumeStep.targetPercent(0, raise = false))
    }

    @Test
    fun reportsTheNearestTen() {
        assertEquals(10, VolumeStep.percent(2, 0, 15))
        assertEquals(30, VolumeStep.percent(5, 0, 15))
        assertEquals(90, VolumeStep.percent(14, 0, 15))
        assertEquals(null, VolumeStep.percent(0, 0, 0))
    }

    @Test
    fun walksInTensOnFifteenSteps() {
        var index = 0
        val raised = (1..10).map {
            index = VolumeStep.targetIndex(index, 0, 15, raise = true)
            VolumeStep.percent(index, 0, 15)
        }
        assertEquals((1..10).map { it * 10 }, raised)
        val lowered = (1..10).map {
            index = VolumeStep.targetIndex(index, 0, 15, raise = false)
            VolumeStep.percent(index, 0, 15)
        }
        assertEquals((9 downTo 0).map { it * 10 }, lowered)
    }

    @Test
    fun alwaysMovesAtLeastOneStep() {
        assertEquals(2, VolumeStep.targetIndex(1, 0, 3, raise = true))
        assertEquals(0, VolumeStep.targetIndex(1, 0, 3, raise = false))
    }
}
