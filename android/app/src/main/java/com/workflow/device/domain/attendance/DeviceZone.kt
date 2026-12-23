package com.workflow.device.domain.attendance

import java.time.ZoneId

interface DeviceZone {
    suspend fun zoneId(): ZoneId
}
