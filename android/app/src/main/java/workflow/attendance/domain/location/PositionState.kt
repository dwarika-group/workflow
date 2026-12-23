package workflow.attendance.domain.location

sealed interface PositionState {
    data object Unavailable : PositionState
    data object Disabled : PositionState
    data object Searching : PositionState
    data class Locked(val distanceMeters: Double) : PositionState
    data class Outside(val distanceMeters: Double) : PositionState
}
