package workflow.attendance.domain.session

import kotlinx.coroutines.flow.StateFlow

interface SessionSource {
    val session: StateFlow<SessionState>
}
