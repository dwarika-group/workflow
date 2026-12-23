package com.workflow.device.domain.location

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PositionLockTest {
    private val origin = GeoFix(22.5726, 88.3639, 8.0)

    private fun north(meters: Double, accuracy: Double = 5.0) =
        GeoFix(origin.latitude + meters / 111_195.0, origin.longitude, accuracy)

    @Test
    fun startsSearchingAndLocksOnFirstAccurateFix() {
        val lock = PositionLock()
        assertEquals(PositionState.Searching, lock.onFix(origin.copy(accuracyMeters = 200.0)))
        assertTrue(lock.onFix(origin) is PositionState.Locked)
        assertEquals(origin, lock.anchor)
    }

    @Test
    fun staysLockedWithinRadius() {
        val lock = PositionLock()
        lock.onFix(origin)
        assertTrue(lock.onFix(north(40.0)) is PositionState.Locked)
    }

    @Test
    fun reportsOutsideBeyondRadiusPlusAccuracy() {
        val lock = PositionLock()
        lock.onFix(origin)
        val state = lock.onFix(north(80.0, accuracy = 10.0))
        assertTrue(state is PositionState.Outside)
        assertEquals(80.0, (state as PositionState.Outside).distanceMeters, 1.0)
    }

    @Test
    fun inaccurateFixKeepsLastState() {
        val lock = PositionLock()
        lock.onFix(origin)
        lock.onFix(north(80.0))
        assertTrue(lock.onFix(north(500.0, accuracy = 300.0)) is PositionState.Outside)
    }

    @Test
    fun signalLossKeepsAnchor() {
        val lock = PositionLock()
        lock.onFix(origin)
        assertEquals(PositionState.Searching, lock.onSignalLost())
        assertEquals(origin, lock.anchor)
        assertTrue(lock.onFix(north(10.0)) is PositionState.Locked)
    }

    @Test
    fun distanceIsHaversine() {
        assertEquals(1000.0, PositionLock.distanceMeters(origin, north(1000.0)), 1.0)
    }
}
