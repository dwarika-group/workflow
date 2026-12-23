package workflow.attendance.data.remote.auth

import okhttp3.Interceptor
import okhttp3.Response
import javax.inject.Inject
import javax.inject.Provider

class AuthInterceptor @Inject constructor(
    private val tokens: Provider<TokenProvider>,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val token = tokens.get().accessToken()
        val request = if (token == null) chain.request() else chain.request().newBuilder()
            .header(AUTHORIZATION, bearer(token))
            .build()
        return chain.proceed(request)
    }

    companion object {
        const val AUTHORIZATION = "Authorization"
        fun bearer(token: String) = "Bearer $token"
        fun tokenOf(header: String?): String? = header?.removePrefix("Bearer ")?.trim()?.takeIf { it.isNotEmpty() }
    }
}
