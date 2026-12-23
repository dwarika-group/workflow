package workflow.attendance.domain.system

import kotlinx.coroutines.flow.StateFlow

interface NetworkStatus {
    val online: StateFlow<Boolean>
}
