package com.workflow.device.service

import kotlinx.coroutines.delay
import com.workflow.device.data.log.AppLog
import com.workflow.device.data.repository.PunchRepository
import com.workflow.device.domain.queue.QueueBackoffPolicy
import com.workflow.device.domain.queue.SendOutcome
import javax.inject.Inject

class PunchSender @Inject constructor(
    private val punches: PunchRepository,
) {
    suspend fun run() {
        var units = QueueBackoffPolicy.INITIAL_DELAY
        while (true) {
            val wait = QueueBackoffPolicy.interval(units).toMillis()
            delay(wait)
            val outcome = punches.sendNextBatch()
            val next = QueueBackoffPolicy.next(units, outcome)
            if (outcome != SendOutcome.EMPTY && outcome != SendOutcome.SENT) {
                AppLog.info("Queue: outcome $outcome after waiting $wait ms, next wait ${QueueBackoffPolicy.interval(next).toMillis()} ms")
            }
            units = next
        }
    }
}
