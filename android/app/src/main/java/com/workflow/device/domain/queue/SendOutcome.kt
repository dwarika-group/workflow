package com.workflow.device.domain.queue

enum class SendOutcome {
    SENT,
    EMPTY,
    DROPPED,
    RETRY,
}
