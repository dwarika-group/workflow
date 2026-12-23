package com.workflow.device.data.local.db

import androidx.room.Database
import androidx.room.RoomDatabase

@Database(
    entities = [
        EmployeeEntity::class,
        FaceEntity::class,
        PunchQueueEntity::class,
        ScreensaverEntity::class,
    ],
    version = 13,
    exportSchema = false,
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun employeeDao(): EmployeeDao
    abstract fun faceDao(): FaceDao
    abstract fun punchQueueDao(): PunchQueueDao
    abstract fun screensaverDao(): ScreensaverDao

    companion object {
        const val NAME = "attendance.db"
    }
}
