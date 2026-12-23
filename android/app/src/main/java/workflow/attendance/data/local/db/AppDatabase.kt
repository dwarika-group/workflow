package workflow.attendance.data.local.db

import androidx.room.Database
import androidx.room.RoomDatabase

@Database(
    entities = [
        EmployeeEntity::class,
        FaceEntity::class,
        PunchQueueEntity::class,
    ],
    version = 11,
    exportSchema = false,
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun employeeDao(): EmployeeDao
    abstract fun faceDao(): FaceDao
    abstract fun punchQueueDao(): PunchQueueDao

    companion object {
        const val NAME = "attendance.db"
    }
}
