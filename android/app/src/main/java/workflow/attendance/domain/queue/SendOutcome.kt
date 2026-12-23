package workflow.attendance.domain.queue

enum class SendOutcome {
    SENT,
    EMPTY,
    DROPPED,
    RETRY,
}
