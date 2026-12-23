package workflow.attendance.domain.attendance

import java.time.ZoneId

interface DeviceZone {
    suspend fun zoneId(): ZoneId
}
