package com.workflow.device.data.remote.auth

import com.workflow.device.data.log.AppLog
import okhttp3.Authenticator
import okhttp3.Request
import okhttp3.Response
import okhttp3.Route
import javax.inject.Inject
import javax.inject.Provider

class TokenAuthenticator @Inject constructor(
    private val tokens: Provider<TokenProvider>,
) : Authenticator {
    override fun authenticate(route: Route?, response: Response): Request? {
        val path = response.request.url.encodedPath
        if (response.priorResponse != null) {
            AppLog.warn("Auth: $path still refused after a token refresh")
            return null
        }
        AppLog.info("Auth: $path returned ${response.code}, refreshing the token")
        val failed = AuthInterceptor.tokenOf(response.request.header(AuthInterceptor.AUTHORIZATION))
        val token = tokens.get().refreshAfter(failed) ?: return null.also { AppLog.warn("Auth: token refresh failed") }
        AppLog.info("Auth: token refreshed, retrying $path")
        return response.request.newBuilder()
            .header(AuthInterceptor.AUTHORIZATION, AuthInterceptor.bearer(token))
            .build()
    }
}
