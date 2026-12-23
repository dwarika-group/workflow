package com.workflow.device.service

import kotlinx.coroutines.delay
import com.workflow.device.data.repository.PunchRepository
import com.workflow.device.domain.queue.QueueBackoffPolicy
import javax.inject.Inject

class PunchSender @Inject constructor(
    private val punches: PunchRepository,
) {
    suspend fun run() {
        var units = QueueBackoffPolicy.INITIAL_DELAY
        while (true) {
            delay(QueueBackoffPolicy.interval(units).toMillis())
            units = QueueBackoffPolicy.next(units, punches.sendNextBatch())
        }
    }
}
