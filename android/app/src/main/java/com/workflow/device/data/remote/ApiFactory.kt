package com.workflow.device.data.remote

import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import com.workflow.device.data.remote.api.DeviceApi
import com.workflow.device.data.remote.api.PairingApi
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Named
import javax.inject.Singleton

@Singleton
class ApiFactory @Inject constructor(
    @Named(PLAIN_CLIENT) private val plainClient: OkHttpClient,
    @Named(DEVICE_CLIENT) private val deviceClient: dagger.Lazy<OkHttpClient>,
    private val json: Json,
) {
    private val pairing = ConcurrentHashMap<String, PairingApi>()
    private val device = ConcurrentHashMap<String, DeviceApi>()

    fun pairing(api: String): PairingApi = pairing.getOrPut(api) { build(api, plainClient).create(PairingApi::class.java) }

    fun device(api: String): DeviceApi = device.getOrPut(api) { build(api, deviceClient.get()).create(DeviceApi::class.java) }

    private fun build(api: String, client: OkHttpClient): Retrofit = Retrofit.Builder()
        .baseUrl(api.trimEnd('/') + "/")
        .client(client)
        .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
        .build()

    companion object {
        const val PLAIN_CLIENT = "plain"
        const val DEVICE_CLIENT = "device"
    }
}
