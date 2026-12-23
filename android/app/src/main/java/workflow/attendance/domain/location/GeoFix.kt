package workflow.attendance.domain.location

data class GeoFix(
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Double,
)
