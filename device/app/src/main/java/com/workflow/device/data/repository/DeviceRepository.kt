package com.workflow.device.data.repository

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.ResponseBody
import com.workflow.device.data.local.secure.DeviceCredentials
import com.workflow.device.data.local.secure.StoredDevice
import com.workflow.device.data.log.AppLog
import com.workflow.device.data.remote.ApiFactory
import com.workflow.device.data.remote.auth.AuthInterceptor
import com.workflow.device.data.remote.auth.SingleFlightRefresher
import com.workflow.device.data.remote.auth.TokenProvider
import com.workflow.device.data.remote.dto.Envelope
import com.workflow.device.data.remote.dto.ErrorDto
import com.workflow.device.data.remote.dto.PairedDeviceDto
import com.workflow.device.data.remote.dto.PairingCodeDto
import com.workflow.device.di.ApplicationScope
import com.workflow.device.domain.attendance.DeviceZone
import com.workflow.device.domain.pairing.DevicePairing
import com.workflow.device.domain.pairing.PairingPayload
import com.workflow.device.domain.pairing.PairingResult
import com.workflow.device.domain.session.SessionSource
import com.workflow.device.domain.session.SessionState
import java.io.IOException
import java.time.ZoneId
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class DeviceRepository @Inject constructor(
    private val credentials: DeviceCredentials,
    private val apis: ApiFactory,
    private val json: Json,
    @ApplicationScope private val scope: CoroutineScope,
) : DevicePairing, DeviceZone, SessionSource, TokenProvider {
    private val state = MutableStateFlow<SessionState>(SessionState.Loading)
    override val session: StateFlow<SessionState> = state.asStateFlow()

    private val refresher = SingleFlightRefresher(
        currentToken = { credentials.read()?.accessToken },
        refresh = ::refreshBlocking,
    )

    init {
        scope.launch(Dispatchers.IO) {
            val stored = credentials.read()
            state.value = stored?.let { SessionState.Paired(it.id, it.name, it.timezone) } ?: SessionState.Unpaired(null)
        }
    }

    fun device(): StoredDevice? = credentials.read()

    override suspend fun pair(payload: PairingPayload): PairingResult = withContext(Dispatchers.IO) {
        val response = try {
            apis.pairing(payload.api).verifyCode(payload.id, PairingCodeDto(payload.code))
        } catch (error: IOException) {
            AppLog.warn("Pairing request failed", error)
            return@withContext PairingResult.Unreachable
        }
        if (!response.isSuccessful) {
            val error = decodeError(response.errorBody())
            AppLog.warn("Pairing refused with ${response.code()}")
            if (response.code() >= 500 || error?.message == null) return@withContext PairingResult.Unreachable
            return@withContext PairingResult.Rejected(error.message, error.data?.expired == true)
        }
        val body = runCatching {
            json.decodeFromString(Envelope.serializer(PairedDeviceDto.serializer()), response.body()!!.string())
        }.getOrNull()
        val auth = body?.auth
        val device = body?.data?.device
        if (auth?.refreshToken == null || device == null || device.id != payload.id) {
            AppLog.warn("Pairing response was incomplete")
            return@withContext PairingResult.Unreachable
        }
        if (runCatching { ZoneId.of(device.timezone) }.isFailure) {
            AppLog.warn("Device timezone is not recognised")
            return@withContext PairingResult.Unreachable
        }
        val stored = StoredDevice(
            id = device.id,
            api = payload.api,
            name = device.name,
            timezone = device.timezone,
            accessToken = auth.accessToken,
            refreshToken = auth.refreshToken,
        )
        credentials.save(stored)
        AppLog.info("Device paired")
        state.value = SessionState.Paired(stored.id, stored.name, stored.timezone)
        PairingResult.Paired(device.name)
    }

    override fun knownDeviceId(): String? = credentials.readProfile()?.id

    override suspend fun zoneId(): ZoneId {
        val timezone = credentials.readProfile()?.timezone
        return timezone?.let { runCatching { ZoneId.of(it) }.getOrNull() } ?: ZoneId.of("UTC")
    }

    override fun accessToken(): String? = credentials.read()?.accessToken

    override fun refreshAfter(failedToken: String?): String? = refresher.tokenAfter(failedToken)

    suspend fun refreshAccess(): String? = withContext(Dispatchers.IO) { refresher.tokenAfter(accessToken()) }

    fun applyDeviceEvent(payload: String) {
        val shaped = runCatching { json.decodeFromString(PairedDeviceDto.serializer(), payload).device }.getOrNull()
        val stored = credentials.read()
        if (shaped == null || stored == null || shaped.id != stored.id) {
            AppLog.warn("Device event ignored")
            return
        }
        credentials.updateAccess(stored.accessToken, shaped.name, shaped.timezone)
        val current = state.value
        if (current is SessionState.Paired) {
            AppLog.info("Device details updated")
            state.value = current.copy(deviceName = shaped.name, timezone = shaped.timezone)
        }
    }

    override fun onDeviceGone(message: String) {
        endSession(message)
    }

    fun endSession(message: String?) {
        if (state.value is SessionState.Unpaired) return
        AppLog.warn("Pairing ended: ${message ?: "unknown reason"}")
        credentials.clearTokens()
        state.value = SessionState.Unpaired(message)
    }

    private fun refreshBlocking(): String? {
        val device = credentials.read() ?: return null
        val response = try {
            apis.pairing(device.api)
                .refreshToken(device.id, AuthInterceptor.bearer(device.refreshToken))
                .execute()
        } catch (error: IOException) {
            AppLog.warn("Token refresh failed", error)
            return null
        }
        if (response.code() == 401 || response.code() == 403 || response.code() == 404) {
            endSession(decodeError(response.errorBody())?.message)
            return null
        }
        if (!response.isSuccessful) {
            AppLog.warn("Token refresh returned ${response.code()}")
            return null
        }
        val body = runCatching {
            json.decodeFromString(Envelope.serializer(PairedDeviceDto.serializer()), response.body()!!.string())
        }.getOrNull()
        val token = body?.auth?.accessToken ?: return null
        val shaped = body.data?.device
        credentials.updateAccess(token, shaped?.name ?: device.name, shaped?.timezone ?: device.timezone)
        if (shaped != null) {
            val current = state.value
            if (current is SessionState.Paired) {
                state.value = current.copy(deviceName = shaped.name, timezone = shaped.timezone)
            }
        }
        AppLog.info("Access token refreshed")
        return token
    }

    private fun decodeError(body: ResponseBody?): ErrorDto? =
        runCatching { json.decodeFromString(ErrorDto.serializer(), body!!.string()) }.getOrNull()
}
