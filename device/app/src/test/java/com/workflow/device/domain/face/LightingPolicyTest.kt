package com.workflow.device.domain.face

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LightingPolicyTest {
    private val good = LightingStats(
        backgroundClipped = 0.01,
        backgroundMean = 110.0,
        faceMean = 120.0,
        faceClipped = 0.01,
        halfDifference = 0.1,
        sharpness = 80.0,
    )

    @Test
    fun goodLightPasses() {
        assertNull(LightingPolicy.issue(good))
    }

    @Test
    fun eachProblemIsNamed() {
        assertEquals(LightingIssue.LIGHT_INTO_CAMERA, LightingPolicy.issue(good.copy(backgroundClipped = 0.3)))
        assertEquals(LightingIssue.BACKLIGHT, LightingPolicy.issue(good.copy(backgroundMean = 220.0, faceMean = 80.0)))
        assertEquals(LightingIssue.TOO_DARK, LightingPolicy.issue(good.copy(backgroundMean = 30.0, faceMean = 25.0)))
        assertEquals(LightingIssue.GLARE, LightingPolicy.issue(good.copy(faceClipped = 0.3)))
        assertEquals(LightingIssue.UNEVEN, LightingPolicy.issue(good.copy(halfDifference = 0.7)))
        assertEquals(LightingIssue.BLUR, LightingPolicy.issue(good.copy(sharpness = 5.0)))
    }

    @Test
    fun theWorstProblemWins() {
        val everything = LightingStats(0.3, 220.0, 25.0, 0.3, 0.7, 5.0)
        assertEquals(LightingIssue.LIGHT_INTO_CAMERA, LightingPolicy.issue(everything))
        assertEquals(LightingIssue.BACKLIGHT, LightingPolicy.issue(everything.copy(backgroundClipped = 0.0)))
    }

    @Test
    fun messageShowsOnlyAfterOneSecond() {
        val debouncer = LightingDebouncer()
        assertNull(debouncer.onFrame(LightingIssue.GLARE, 0))
        assertNull(debouncer.onFrame(LightingIssue.GLARE, 999))
        assertEquals(LightingIssue.GLARE, debouncer.onFrame(LightingIssue.GLARE, 1_000))
    }

    @Test
    fun messageHidesOneSecondAfterLightIsFine() {
        val debouncer = LightingDebouncer()
        debouncer.onFrame(LightingIssue.GLARE, 0)
        debouncer.onFrame(LightingIssue.GLARE, 1_000)
        assertEquals(LightingIssue.GLARE, debouncer.onFrame(null, 1_100))
        assertEquals(LightingIssue.GLARE, debouncer.onFrame(null, 2_099))
        assertNull(debouncer.onFrame(null, 2_100))
    }

    @Test
    fun aBriefGoodFrameDoesNotFlicker() {
        val debouncer = LightingDebouncer()
        debouncer.onFrame(LightingIssue.GLARE, 0)
        debouncer.onFrame(LightingIssue.GLARE, 1_000)
        debouncer.onFrame(null, 1_100)
        assertEquals(LightingIssue.GLARE, debouncer.onFrame(LightingIssue.GLARE, 1_200))
    }

    @Test
    fun aChangingProblemWaitsAgain() {
        val debouncer = LightingDebouncer()
        debouncer.onFrame(LightingIssue.GLARE, 0)
        assertNull(debouncer.onFrame(LightingIssue.BLUR, 600))
        assertNull(debouncer.onFrame(LightingIssue.BLUR, 1_500))
        assertEquals(LightingIssue.BLUR, debouncer.onFrame(LightingIssue.BLUR, 1_600))
    }
}
