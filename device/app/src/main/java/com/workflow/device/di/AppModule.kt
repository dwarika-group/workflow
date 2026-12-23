package com.workflow.device.di

import android.content.Context
import androidx.room.Room
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import com.workflow.device.data.remote.LoggingInterceptor
import com.workflow.device.data.local.db.AppDatabase
import com.workflow.device.data.local.db.EmployeeDao
import com.workflow.device.data.remote.ApiFactory
import com.workflow.device.data.remote.auth.AuthInterceptor
import com.workflow.device.data.remote.auth.DeviceGoneInterceptor
import com.workflow.device.data.remote.auth.TokenAuthenticator
import com.workflow.device.domain.face.FaceWorkers
import com.workflow.device.domain.face.ScanPolicy
import java.time.Clock
import java.time.Duration
import java.util.concurrent.Executors
import javax.inject.Named
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {
    @Provides
    @Singleton
    fun json(): Json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        coerceInputValues = true
    }

    @Provides
    @Singleton
    fun clock(): Clock = Clock.systemUTC()

    @Provides
    @Singleton
    @ApplicationScope
    fun applicationScope(): CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    @Provides
    @Singleton
    @FaceWorkers
    fun faceWorkers(): List<@JvmSuppressWildcards CoroutineDispatcher> = List(ScanPolicy.WORKERS) { index ->
        Executors.newSingleThreadExecutor { task ->
            Thread(task, "face-worker-${index + 1}").apply { isDaemon = true }
        }.asCoroutineDispatcher()
    }

    @Provides
    @Singleton
    @Named(ApiFactory.PLAIN_CLIENT)
    fun plainClient(): OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(Duration.ofSeconds(15))
        .readTimeout(Duration.ofSeconds(30))
        .writeTimeout(Duration.ofSeconds(30))
        .addNetworkInterceptor(LoggingInterceptor())
        .build()

    @Provides
    @Singleton
    @Named(ApiFactory.DEVICE_CLIENT)
    fun deviceClient(
        @Named(ApiFactory.PLAIN_CLIENT) plain: OkHttpClient,
        auth: AuthInterceptor,
        gone: DeviceGoneInterceptor,
        authenticator: TokenAuthenticator,
    ): OkHttpClient = plain.newBuilder()
        .addInterceptor(gone)
        .addInterceptor(auth)
        .authenticator(authenticator)
        .build()

    @Provides
    @Singleton
    fun database(@ApplicationContext context: Context): AppDatabase =
        Room.databaseBuilder(context, AppDatabase::class.java, AppDatabase.NAME)
            .fallbackToDestructiveMigration(true)
            .build()

    @Provides
    fun employeeDao(database: AppDatabase): EmployeeDao = database.employeeDao()
}
