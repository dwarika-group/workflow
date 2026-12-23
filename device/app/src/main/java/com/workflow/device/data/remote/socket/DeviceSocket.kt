package com.workflow.device.data.remote.socket

import io.socket.client.IO
import io.socket.client.Socket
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
import java.net.URI
import javax.inject.Inject
import javax.inject.Named
import javax.inject.Singleton

@Singleton
class DeviceSocket @Inject constructor(
    private val devices: DeviceRepository,
    private val employees: EmployeeRepository,
    private val screensavers: ScreensaverRepository,
    @Named(ApiFactory.PLAIN_CLIENT) private val client: OkHttpClient,
) {
    private var socket: Socket? = null
    private var scope: CoroutineScope? = null
    private var recovery: Job? = null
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
        next.on(Socket.EVENT_CONNECT) {
            AppLog.info("Socket connected")
            syncRequests.trySend(Unit)
            screensaverRequests.trySend(Unit)
        }
        next.on(Socket.EVENT_DISCONNECT) { args ->
            val reason = args.firstOrNull()?.toString()
            AppLog.info("Socket disconnected ($reason)")
            if (reason == SERVER_DISCONNECT) recover()
        }
        next.on(Socket.EVENT_CONNECT_ERROR) { args ->
            if (args.firstOrNull() is JSONObject) {
                AppLog.warn("Socket login was refused")
                recover()
            }
        }
        listOf(EVENT_CREATE, EVENT_MODIFY, EVENT_REACTIVATE).forEach { event ->
            next.on(event) { args -> AppLog.info("Socket event: $event"); launch { employees.applyUpsertEvent(args.firstOrNull()?.toString().orEmpty()) } }
        }
        next.on(EVENT_DEACTIVATE) { args ->
            AppLog.info("Socket event: $EVENT_DEACTIVATE")
            launch { employees.applyRemovalEvent(args.firstOrNull()?.toString().orEmpty()) }
        }
        listOf(EVENT_SCREENSAVER_CREATE, EVENT_SCREENSAVER_MODIFY).forEach { event ->
            next.on(event) { args -> AppLog.info("Socket event: $event"); launch { screensavers.applyUpsertEvent(args.firstOrNull()?.toString().orEmpty()) } }
        }
        next.on(EVENT_SCREENSAVER_REMOVE) { args ->
            AppLog.info("Socket event: $EVENT_SCREENSAVER_REMOVE")
            launch { screensavers.applyRemovalEvent(args.firstOrNull()?.toString().orEmpty()) }
        }
        socket = next
        next.connect()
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
        const val EVENT_SCREENSAVER_CREATE = "screensavers:create"
        const val EVENT_SCREENSAVER_MODIFY = "screensavers:modify"
        const val EVENT_SCREENSAVER_REMOVE = "screensavers:remove"
        const val RECOVERY_START_MS = 5_000L
        const val RECOVERY_MAX_MS = 60_000L
    }
}
