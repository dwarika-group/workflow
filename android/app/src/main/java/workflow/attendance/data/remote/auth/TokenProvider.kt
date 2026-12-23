package workflow.attendance.data.remote.auth

interface TokenProvider {
    fun accessToken(): String?
    fun refreshAfter(failedToken: String?): String?
    fun onDeviceGone(message: String)
}
