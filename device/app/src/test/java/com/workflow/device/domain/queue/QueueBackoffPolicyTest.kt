package com.workflow.device.domain.queue

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Duration

class QueueBackoffPolicyTest {
    @Test
    fun retriesGrowByOneUpToFive() {
        var delay = QueueBackoffPolicy.INITIAL_DELAY
        val seen = (1..7).map { delay = QueueBackoffPolicy.next(delay, SendOutcome.RETRY); delay }
        assertEquals(listOf(2, 3, 4, 5, 5, 5, 5), seen)
    }

    @Test
    fun successResetsToOne() {
        assertEquals(1, QueueBackoffPolicy.next(5, SendOutcome.SENT))
        assertEquals(1, QueueBackoffPolicy.next(3, SendOutcome.EMPTY))
        assertEquals(1, QueueBackoffPolicy.next(4, SendOutcome.DROPPED))
    }

    @Test
    fun intervalRunsFromOneToFiveMinutes() {
        assertEquals(Duration.ofSeconds(60), QueueBackoffPolicy.interval(1))
        assertEquals(Duration.ofSeconds(300), QueueBackoffPolicy.interval(5))
        assertEquals(Duration.ofSeconds(300), QueueBackoffPolicy.interval(9))
    }
}
