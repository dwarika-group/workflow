package com.workflow.device.data.system

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import com.workflow.device.data.log.AppLog
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class NetworkLog @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    @Volatile
    private var started = false

    @Volatile
    private var last: String? = null

    fun start() {
        if (started) return
        started = true
        val manager = context.getSystemService(ConnectivityManager::class.java) ?: return
        runCatching { manager.registerDefaultNetworkCallback(callback) }
            .onFailure { AppLog.warn("Network: monitor could not start", it) }
            .onSuccess { if (manager.activeNetwork == null) AppLog.warn("Network: none at start") }
    }

    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            AppLog.info("Network: available ($network)")
        }

        override fun onLost(network: Network) {
            last = null
            AppLog.warn("Network: lost ($network)")
        }

        override fun onUnavailable() {
            AppLog.warn("Network: unavailable")
        }

        override fun onBlockedStatusChanged(network: Network, blocked: Boolean) {
            AppLog.info("Network: ${if (blocked) "blocked" else "unblocked"} for this app ($network)")
        }

        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
            val summary = describe(capabilities)
            if (summary == last) return
            last = summary
            AppLog.info(
                "Network: $summary, down ${capabilities.linkDownstreamBandwidthKbps} kbps, " +
                    "up ${capabilities.linkUpstreamBandwidthKbps} kbps ($network)",
            )
        }
    }

    private fun describe(capabilities: NetworkCapabilities): String {
        val transports = TRANSPORTS.filter { (type, _) -> capabilities.hasTransport(type) }.joinToString("+") { it.second }
        val internet = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        val validated = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        val metered = !capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
        return "${transports.ifEmpty { "unknown" }}, internet ${if (internet) "yes" else "no"}, " +
            "validated ${if (validated) "yes" else "no"}, ${if (metered) "metered" else "not metered"}"
    }

    private companion object {
        val TRANSPORTS = listOf(
            NetworkCapabilities.TRANSPORT_WIFI to "Wi-Fi",
            NetworkCapabilities.TRANSPORT_CELLULAR to "mobile data",
            NetworkCapabilities.TRANSPORT_ETHERNET to "Ethernet",
            NetworkCapabilities.TRANSPORT_VPN to "VPN",
        )
    }
}
