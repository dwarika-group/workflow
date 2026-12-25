package com.workflow.device.data.remote.socket

import io.socket.client.Ack
import io.socket.client.IO
import io.socket.client.Manager
import io.socket.client.Socket
import io.socket.engineio.client.Transport
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import org.json.JSONObject
import com.workflow.device.data.log.AppLog
import com.workflow.device.data.remote.ApiFactory
import com.workflow.device.data.repository.DeviceRepository
import com.workflow.device.data.repository.EmployeeRepository
import com.workflow.device.data.repository.ScreensaverRepository
import com.workflow.device.data.system.DeviceLogcat
import com.workflow.device.data.system.DeviceVitals
import org.json.JSONArray
import java.net.URI
import javax.inject.Inject
import javax.inject.Named
import javax.inject.Singleton

@Singleton
class DeviceSocket @Inject constructor(
    private val devices: DeviceRepository,
    private val employees: EmployeeRepository,
    private val screensavers: ScreensaverRepository,
    private val vitals: DeviceVitals,
    private val logcat: DeviceLogcat,
    @Named(ApiFactory.PLAIN_CLIENT) private val client: OkHttpClient,
) {
    private var socket: Socket? = null
    private var scope: CoroutineScope? = null
    private var recovery: Job? = null
    private var vitalsJob: Job? = null
    private val syncRequests = Channel<Unit>(Channel.CONFLATED)
    private val screensaverRequests = Channel<Unit>(Channel.CONFLATED)

    @Synchronized
    fun start(scope: CoroutineScope) {
        if (this.scope != null) return
        this.scope = scope
        scope.launch(Dispatchers.IO) {
            for (request in syncRequests) employees.syncUntilDone()
        }
        scope.launch(Dispatchers.IO) {
            for (request in screensaverRequests) screensavers.syncUntilDone()
        }
        syncRequests.trySend(Unit)
        screensaverRequests.trySend(Unit)
        connect()
    }

    @Synchronized
    fun stop() {
        stopVitals()
        stopLogs()
        recovery?.cancel()
        recovery = null
        socket?.off()
        socket?.disconnect()
        socket = null
        scope = null
    }

    @Synchronized
    private fun connect() {
        val device = devices.device() ?: return
        socket?.off()
        socket?.disconnect()
        val origin = URI(device.api).let { URI(it.scheme, null, it.host, it.port, null, null, null) }
        val options = IO.Options.builder()
            .setPath(SOCKET_PATH)
            .setAuth(mapOf("token" to device.accessToken, "device_id" to device.id))
            .setReconnection(true)
            .build()
        options.callFactory = client
        options.webSocketFactory = client
        val next = IO.socket(origin.resolve(NAMESPACE), options)
        AppLog.info("Socket connecting to ${origin.host}$NAMESPACE")
        watchManager(next.io())
        next.on(Socket.EVENT_CONNECT) {
            AppLog.info("Socket connected (id ${next.id()})")
            syncRequests.trySend(Unit)
            screensaverRequests.trySend(Unit)
        }
        next.on(Socket.EVENT_DISCONNECT) { args ->
            val reason = args.firstOrNull()?.toString()
            AppLog.info("Socket disconnected ($reason)")
            stopVitals()
            stopLogs()
            if (reason == SERVER_DISCONNECT) recover()
        }
        next.on(Socket.EVENT_CONNECT_ERROR) { args ->
            AppLog.warn("Socket connect error: ${describeError(args.firstOrNull())}")
            if (args.firstOrNull() is JSONObject) {
                AppLog.warn("Socket login was refused")
                recover()
            }
        }
        listOf(EVENT_CREATE, EVENT_MODIFY, EVENT_REACTIVATE).forEach { event ->
            next.on(event) { args -> AppLog.info("event: $event"); launch { employees.applyUpsertEvent(args.firstOrNull()?.toString().orEmpty()) } }
        }
        next.on(EVENT_DEACTIVATE) { args ->
            AppLog.info("event: $EVENT_DEACTIVATE")
            launch { employees.applyRemovalEvent(args.firstOrNull()?.toString().orEmpty()) }
        }
        next.on(EVENT_DEVICE_MODIFY) { args ->
            AppLog.info("event: $EVENT_DEVICE_MODIFY")
            launch { devices.applyDeviceEvent(args.firstOrNull()?.toString().orEmpty()) }
        }
        listOf(EVENT_SCREENSAVER_CREATE, EVENT_SCREENSAVER_MODIFY).forEach { event ->
            next.on(event) { args -> AppLog.info("event: $event"); launch { screensavers.applyUpsertEvent(args.firstOrNull()?.toString().orEmpty()) } }
        }
        next.on(EVENT_SCREENSAVER_REMOVE) { args ->
            AppLog.info("event: $EVENT_SCREENSAVER_REMOVE")
            launch { screensavers.applyRemovalEvent(args.firstOrNull()?.toString().orEmpty()) }
        }
        next.on(EVENT_VITALS_START) { args ->
            AppLog.info("event: $EVENT_VITALS_START")
            startVitals(next)
            (args.lastOrNull() as? Ack)?.call(true)
        }
        next.on(EVENT_VITALS_STOP) {
            AppLog.info("event: $EVENT_VITALS_STOP")
            stopVitals()
        }
        next.on(EVENT_LOGS_START) { args ->
            AppLog.info("event: $EVENT_LOGS_START")
            val ack = args.lastOrNull() as? Ack
            ack?.call(startLogs(next))
        }
        next.on(EVENT_LOGS_STOP) {
            AppLog.info("event: $EVENT_LOGS_STOP")
            stopLogs()
        }
        next.on(EVENT_VITALS_VOLUME) { args ->
            val raise = (args.firstOrNull() as? JSONObject)?.optString("direction") == "UP"
            AppLog.info("event: $EVENT_VITALS_VOLUME")
            val ack = args.lastOrNull() as? Ack
            launch {
                vitals.adjustVolume(raise)
                sendVitals(next)
                ack?.call(true)
            }
        }
        next.on(EVENT_VITALS_RINGER) { args ->
            val mode = (args.firstOrNull() as? JSONObject)?.optString("mode").orEmpty()
            AppLog.info("event: $EVENT_VITALS_RINGER")
            val ack = args.lastOrNull() as? Ack
            launch {
                val changed = vitals.setRinger(mode)
                sendVitals(next)
                ack?.call(changed)
            }
        }
        socket = next
        next.connect()
    }

    @Synchronized
    private fun startVitals(target: Socket) {
        if (vitalsJob?.isActive == true) return
        val scope = scope ?: return
        AppLog.info("Vitals stream started")
        vitals.start()
        vitalsJob = scope.launch(Dispatchers.IO) {
            while (true) {
                sendVitals(target)
                delay(VITALS_INTERVAL_MS)
            }
        }
    }

    @Synchronized
    private fun stopVitals() {
        val job = vitalsJob ?: return
        vitalsJob = null
        job.cancel()
        vitals.stop()
        AppLog.info("Vitals stream stopped")
    }

    @Synchronized
    private fun startLogs(target: Socket): Boolean {
        if (logcat.running) return true
        val scope = scope ?: return false
        return runCatching {
            logcat.start(scope) { lines ->
                if (target.connected()) target.emit(EVENT_LOGS, JSONObject().put("lines", JSONArray(lines)))
            }
            AppLog.info("Logs stream started")
            true
        }.getOrElse {
            AppLog.warn("Logs stream could not start", it)
            false
        }
    }

    @Synchronized
    private fun stopLogs() {
        if (!logcat.running) return
        logcat.stop()
        AppLog.info("Logs stream stopped")
    }

    private suspend fun sendVitals(target: Socket) {
        runCatching { vitals.snapshot() }
            .onSuccess { if (target.connected()) target.emit(EVENT_VITALS, it) }
            .onFailure { AppLog.warn("Vitals could not be read", it) }
    }

    private fun watchManager(manager: Manager) {
        MANAGER_EVENTS.forEach(manager::off)
        manager.on(Manager.EVENT_OPEN) { AppLog.info("Socket engine opened") }
        manager.on(Manager.EVENT_CLOSE) { args -> AppLog.info("Socket engine closed (${args.firstOrNull()})") }
        manager.on(Manager.EVENT_ERROR) { args -> AppLog.warn("Socket engine error: ${describeError(args.firstOrNull())}") }
        manager.on(Manager.EVENT_RECONNECT_ATTEMPT) { args -> AppLog.info("Socket reconnect attempt ${args.firstOrNull() ?: ""}".trim()) }
        manager.on(Manager.EVENT_RECONNECT) { args -> AppLog.info("Socket reconnected after ${args.firstOrNull() ?: "?"} attempts") }
        manager.on(Manager.EVENT_RECONNECT_ERROR) { args -> AppLog.warn("Socket reconnect error: ${describeError(args.firstOrNull())}") }
        manager.on(Manager.EVENT_RECONNECT_FAILED) { AppLog.warn("Socket reconnect gave up") }
        manager.on(Manager.EVENT_TRANSPORT) { args ->
            val transport = args.firstOrNull() as? Transport ?: return@on
            AppLog.info("transport: ${transport.name}")
            transport.on(Transport.EVENT_ERROR) { error -> AppLog.warn("Socket ${transport.name} error: ${describeError(error.firstOrNull())}") }
            transport.on(Transport.EVENT_CLOSE) { AppLog.info("Socket ${transport.name} closed") }
        }
    }

    private fun describeError(error: Any?): String = when (error) {
        null -> "unknown"
        is JSONObject -> error.optString("message").ifEmpty { "refused by the server" }
        is Throwable -> listOfNotNull(error.javaClass.simpleName, error.message, error.cause?.let { "${it.javaClass.simpleName}: ${it.message}" })
            .joinToString(": ")
        else -> error.toString()
    }

    @Synchronized
    private fun recover() {
        if (recovery?.isActive == true) return
        val scope = scope ?: return
        recovery = scope.launch(Dispatchers.IO) {
            var wait = RECOVERY_START_MS
            while (true) {
                if (devices.device() == null) return@launch
                if (devices.refreshAccess() != null) {
                    connect()
                    return@launch
                }
                if (devices.device() == null) return@launch
                delay(wait)
                wait = (wait * 2).coerceAtMost(RECOVERY_MAX_MS)
            }
        }
    }

    private fun launch(block: suspend () -> Unit) {
        scope?.launch(Dispatchers.IO) { block() }
    }

    private companion object {
        const val SOCKET_PATH = "/api/v1/ws"
        const val NAMESPACE = "/attendance-devices"
        const val SERVER_DISCONNECT = "io server disconnect"
        const val EVENT_CREATE = "employees:create"
        const val EVENT_MODIFY = "employees:modify"
        const val EVENT_REACTIVATE = "employees:reactivate"
        const val EVENT_DEACTIVATE = "employees:deactivate"
        const val EVENT_DEVICE_MODIFY = "device:modify"
        const val EVENT_SCREENSAVER_CREATE = "screensavers:create"
        const val EVENT_SCREENSAVER_MODIFY = "screensavers:modify"
        const val EVENT_SCREENSAVER_REMOVE = "screensavers:remove"
        const val EVENT_VITALS = "vitals"
        const val EVENT_VITALS_START = "vitals:start"
        const val EVENT_VITALS_STOP = "vitals:stop"
        const val EVENT_VITALS_VOLUME = "vitals:volume"
        const val EVENT_VITALS_RINGER = "vitals:ringer"
        const val VITALS_INTERVAL_MS = 1_000L
        const val EVENT_LOGS = "logs"
        const val EVENT_LOGS_START = "logs:start"
        const val EVENT_LOGS_STOP = "logs:stop"
        val MANAGER_EVENTS = listOf(
            Manager.EVENT_OPEN,
            Manager.EVENT_CLOSE,
            Manager.EVENT_ERROR,
            Manager.EVENT_RECONNECT_ATTEMPT,
            Manager.EVENT_RECONNECT,
            Manager.EVENT_RECONNECT_ERROR,
            Manager.EVENT_RECONNECT_FAILED,
            Manager.EVENT_TRANSPORT,
        )
        const val RECOVERY_START_MS = 5_000L
        const val RECOVERY_MAX_MS = 60_000L
    }
}
