package com.workflow.device.data.remote

import com.workflow.device.data.log.AppLog
import okhttp3.Interceptor
import okhttp3.Response
import java.io.IOException

class LoggingInterceptor : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val label = "${request.method} ${request.url.encodedPath}"
        val started = System.nanoTime()
        val response = try {
            chain.proceed(request)
        } catch (error: IOException) {
            AppLog.warn("HTTP $label failed after ${elapsed(started)} ms", error)
            throw error
        }
        if (!response.isSuccessful) AppLog.warn("HTTP $label -> ${response.code} in ${elapsed(started)} ms")
        return response
    }

    private fun elapsed(started: Long) = (System.nanoTime() - started) / 1_000_000
}
