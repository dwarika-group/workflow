package com.workflow.device.data.remote.auth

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
        if (response.priorResponse != null) return null
        val failed = AuthInterceptor.tokenOf(response.request.header(AuthInterceptor.AUTHORIZATION))
        val token = tokens.get().refreshAfter(failed) ?: return null
        return response.request.newBuilder()
            .header(AuthInterceptor.AUTHORIZATION, AuthInterceptor.bearer(token))
            .build()
    }
}
