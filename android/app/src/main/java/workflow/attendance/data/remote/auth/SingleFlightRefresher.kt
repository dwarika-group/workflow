package workflow.attendance.data.remote.auth

class SingleFlightRefresher(
    private val currentToken: () -> String?,
    private val refresh: () -> String?,
) {
    private val lock = Any()

    fun tokenAfter(failedToken: String?): String? = synchronized(lock) {
        val current = currentToken() ?: return null
        if (failedToken != null && current != failedToken) return current
        refresh()
    }
}
