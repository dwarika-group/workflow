package com.workflow.device.data.system

import android.os.Process
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class DeviceLogcat @Inject constructor() {
    private var process: java.lang.Process? = null
    private var jobs: List<Job> = emptyList()

    val running: Boolean
        @Synchronized get() = process != null

    @Synchronized
    fun start(scope: CoroutineScope, send: (List<String>) -> Unit) {
        if (process != null) return
        val started = ProcessBuilder(command()).redirectErrorStream(true).start()
        process = started
        val lines = Channel<String>(Channel.UNLIMITED)
        val reader = scope.launch(Dispatchers.IO) {
            runCatching {
                started.inputStream.bufferedReader().useLines { sequence ->
                    sequence.forEach { line -> if (line.isNotBlank() && !line.startsWith(BUFFER_MARK)) lines.trySend(line.take(LINE_MAX)) }
                }
            }
            lines.close()
        }
        val sender = scope.launch(Dispatchers.IO) {
            val batch = mutableListOf<String>()
            while (isActive) {
                val first = lines.receiveCatching().getOrNull() ?: break
                batch += first
                withTimeoutOrNull(BATCH_WINDOW_MS) {
                    while (batch.size < BATCH_MAX) batch += lines.receiveCatching().getOrNull() ?: break
                }
                send(batch.toList())
                batch.clear()
                delay(BATCH_GAP_MS)
            }
        }
        jobs = listOf(reader, sender)
    }

    @Synchronized
    fun stop() {
        val current = process ?: return
        process = null
        current.destroy()
        jobs.forEach(Job::cancel)
        jobs = emptyList()
    }

    private fun command(): List<String> =
        listOf("logcat", "-v", "raw", "--pid=${Process.myPid()}", "-T", "$BACKLOG", "$TAG:V", "*:S")

    private companion object {
        const val TAG = "Device"
        const val BACKLOG = 200
        const val BATCH_MAX = 200
        const val BATCH_WINDOW_MS = 250L
        const val BATCH_GAP_MS = 50L
        const val LINE_MAX = 4_000
        const val BUFFER_MARK = "--------- "
    }
}
