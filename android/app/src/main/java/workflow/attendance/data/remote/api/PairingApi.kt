package workflow.attendance.data.remote.api

import okhttp3.ResponseBody
import retrofit2.Call
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Path
import workflow.attendance.data.remote.dto.PairingCodeDto

interface PairingApi {
    @POST("attendance/devices/{deviceId}/code/verify")
    suspend fun verifyCode(@Path("deviceId") deviceId: String, @Body body: PairingCodeDto): Response<ResponseBody>

    @POST("attendance/devices/{deviceId}/token/refresh")
    fun refreshToken(@Path("deviceId") deviceId: String, @Header("Authorization") authorization: String): Call<ResponseBody>
}
