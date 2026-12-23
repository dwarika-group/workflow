package workflow.attendance.data.local.secure

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import dagger.hilt.android.qualifiers.ApplicationContext
import workflow.attendance.data.log.AppLog
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class SecureStore @Inject constructor(
    @ApplicationContext private val context: Context,
) : DeviceCredentials {
    private val prefs: SharedPreferences by lazy { open() }
    private val lock = Any()
    private var cached: StoredDevice? = null
    private var loaded = false

    override fun read(): StoredDevice? = synchronized(lock) {
        if (!loaded) {
            cached = load()
            loaded = true
        }
        cached
    }

    override fun readProfile(): DeviceProfile? = synchronized(lock) {
        read()?.let { return@synchronized DeviceProfile(it.id, it.api, it.name, it.timezone) }
        DeviceProfile(
            id = prefs.getString(KEY_ID, null) ?: return@synchronized null,
            api = prefs.getString(KEY_API, null) ?: return@synchronized null,
            name = prefs.getString(KEY_NAME, null).orEmpty(),
            timezone = prefs.getString(KEY_TIMEZONE, null) ?: return@synchronized null,
        )
    }

    override fun save(device: StoredDevice) = synchronized(lock) {
        prefs.edit(commit = true) {
            putString(KEY_ID, device.id)
            putString(KEY_API, device.api)
            putString(KEY_NAME, device.name)
            putString(KEY_TIMEZONE, device.timezone)
            putString(KEY_ACCESS, device.accessToken)
            putString(KEY_REFRESH, device.refreshToken)
        }
        cached = device
        loaded = true
    }

    override fun updateAccess(accessToken: String, name: String, timezone: String) = synchronized(lock) {
        val current = read() ?: return@synchronized
        save(current.copy(accessToken = accessToken, name = name, timezone = timezone))
    }

    override fun clearTokens() = synchronized(lock) {
        prefs.edit(commit = true) {
            remove(KEY_ACCESS)
            remove(KEY_REFRESH)
        }
        cached = null
        loaded = true
    }

    private fun load(): StoredDevice? {
        val id = prefs.getString(KEY_ID, null) ?: return null
        return StoredDevice(
            id = id,
            api = prefs.getString(KEY_API, null) ?: return null,
            name = prefs.getString(KEY_NAME, null).orEmpty(),
            timezone = prefs.getString(KEY_TIMEZONE, null) ?: return null,
            accessToken = prefs.getString(KEY_ACCESS, null) ?: return null,
            refreshToken = prefs.getString(KEY_REFRESH, null) ?: return null,
        )
    }

    private fun open(): SharedPreferences = try {
        create()
    } catch (error: Exception) {
        AppLog.warn("Secure store could not be opened, resetting it", error)
        context.deleteSharedPreferences(FILE)
        create()
    }

    private fun create(): SharedPreferences {
        val key = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        return EncryptedSharedPreferences.create(
            context,
            FILE,
            key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    private companion object {
        const val FILE = "device"
        const val KEY_ID = "id"
        const val KEY_API = "api"
        const val KEY_NAME = "name"
        const val KEY_TIMEZONE = "timezone"
        const val KEY_ACCESS = "access_token"
        const val KEY_REFRESH = "refresh_token"
    }
}
