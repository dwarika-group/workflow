package workflow.attendance.domain.location

import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

class PositionLock {
    var anchor: GeoFix? = null
        private set
    private var last: PositionState = PositionState.Searching

    fun onFix(fix: GeoFix): PositionState {
        if (fix.accuracyMeters > MAX_FIX_ACCURACY_METERS) return last
        val origin = anchor ?: fix.also { anchor = it }
        val distance = distanceMeters(origin, fix)
        last = if (distance - fix.accuracyMeters > LOCK_RADIUS_METERS) {
            PositionState.Outside(distance)
        } else {
            PositionState.Locked(distance)
        }
        return last
    }

    fun onSignalLost(): PositionState {
        last = PositionState.Searching
        return last
    }

    companion object {
        const val LOCK_RADIUS_METERS = 50.0
        const val MAX_FIX_ACCURACY_METERS = 50.0
        private const val EARTH_RADIUS_METERS = 6_371_008.8

        fun distanceMeters(a: GeoFix, b: GeoFix): Double {
            val lat1 = Math.toRadians(a.latitude)
            val lat2 = Math.toRadians(b.latitude)
            val dLat = lat2 - lat1
            val dLon = Math.toRadians(b.longitude - a.longitude)
            val h = sin(dLat / 2).pow(2) + cos(lat1) * cos(lat2) * sin(dLon / 2).pow(2)
            return 2 * EARTH_RADIUS_METERS * asin(sqrt(h.coerceIn(0.0, 1.0)))
        }
    }
}
