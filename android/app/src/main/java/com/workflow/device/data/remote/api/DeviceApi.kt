package com.workflow.device.data.remote.api

import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.Streaming
import retrofit2.http.Url
import com.workflow.device.data.remote.dto.PunchDto

interface DeviceApi {
    @GET("attendance/devices/{deviceId}/employees")
    suspend fun employees(@Path("deviceId") deviceId: String, @Query("page") page: Int): Response<ResponseBody>

    @POST("attendance/devices/{deviceId}/records/create")
    suspend fun createRecords(@Path("deviceId") deviceId: String, @Body punches: List<PunchDto>): Response<ResponseBody>

    @GET("attendance/devices/{deviceId}/screensavers")
    suspend fun screensavers(@Path("deviceId") deviceId: String): Response<ResponseBody>

    @Streaming
    @GET("attendance/devices/{deviceId}/screensavers/{filename}/show")
    suspend fun screensaver(@Path("deviceId") deviceId: String, @Path("filename") filename: String): Response<ResponseBody>

    @Streaming
    @GET
    suspend fun photo(@Url url: String): Response<ResponseBody>
}
