package com.workflow.device.domain.queue

import java.time.Duration

object QueueBackoffPolicy {
    const val INITIAL_DELAY = 1
    const val MAX_DELAY = 5
    const val BATCH_SIZE = 100
    val INTERVAL_UNIT: Duration = Duration.ofSeconds(60)

    fun next(delay: Int, outcome: SendOutcome): Int = when (outcome) {
        SendOutcome.SENT, SendOutcome.EMPTY, SendOutcome.DROPPED -> INITIAL_DELAY
        SendOutcome.RETRY -> if (delay < MAX_DELAY) delay + 1 else MAX_DELAY
    }

    fun interval(delay: Int): Duration = INTERVAL_UNIT.multipliedBy(delay.coerceIn(INITIAL_DELAY, MAX_DELAY).toLong())
}
