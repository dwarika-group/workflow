package workflow.attendance.data.system

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import workflow.attendance.domain.system.NetworkStatus
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AndroidNetworkStatus @Inject constructor(
    @ApplicationContext context: Context,
) : NetworkStatus {
    private val manager = context.getSystemService(ConnectivityManager::class.java)
    private val mutable = MutableStateFlow(true)
    override val online: StateFlow<Boolean> = mutable.asStateFlow()

    init {
        mutable.value = isOnline(manager.activeNetwork?.let(manager::getNetworkCapabilities))
        manager.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
                mutable.value = isOnline(capabilities)
            }

            override fun onLost(network: Network) {
                mutable.value = false
            }
        })
    }

    private fun isOnline(capabilities: NetworkCapabilities?): Boolean =
        capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true &&
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
}
