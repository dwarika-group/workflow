package com.workflow.device.data.remote.auth

import com.workflow.device.data.log.AppLog
import kotlinx.serialization.json.Json
import okhttp3.Interceptor
import okhttp3.Response
import com.workflow.device.data.remote.dto.ErrorDto
import javax.inject.Inject
import javax.inject.Provider

class DeviceGoneInterceptor @Inject constructor(
    private val tokens: Provider<TokenProvider>,
    private val json: Json,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val response = chain.proceed(chain.request())
        if (response.code == 404 || response.code == 403) {
            val message = runCatching {
                json.decodeFromString(ErrorDto.serializer(), response.peekBody(PEEK_BYTES).string()).message
            }.getOrNull()
            if (message == DEVICE_GONE || message == DEVICE_DISABLED) {
                AppLog.warn(if (message == DEVICE_GONE) "Device was deleted on the server, unpairing" else "Device was disabled on the server, unpairing")
                tokens.get().onDeviceGone(message)
            }
        }
        return response
    }

    companion object {
        const val DEVICE_GONE = "Device no longer exists."
        const val DEVICE_DISABLED = "Device is disabled."
        private const val PEEK_BYTES = 4_096L
    }
}
