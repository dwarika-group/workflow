package workflow.attendance.domain.location

import kotlinx.coroutines.flow.StateFlow

interface PositionMonitor {
    val state: StateFlow<PositionState>
    fun start()
}
