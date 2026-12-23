package workflow.attendance.data.local.secure

interface DeviceCredentials {
    fun read(): StoredDevice?
    fun readProfile(): DeviceProfile?
    fun save(device: StoredDevice)
    fun updateAccess(accessToken: String, name: String, timezone: String)
    fun clearTokens()
}
