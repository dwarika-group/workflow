package workflow.attendance.data.local.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface PunchQueueDao {
    @Insert
    suspend fun insert(row: PunchQueueEntity): Long

    @Query("SELECT * FROM queue WHERE executed_at IS NULL ORDER BY created_at, id LIMIT :limit")
    suspend fun pending(limit: Int): List<PunchQueueEntity>

    @Query("UPDATE queue SET executed_at = :at, updated_at = :at WHERE id IN (:ids) AND executed_at IS NULL")
    suspend fun markExecuted(ids: List<Long>, at: Long)

    @Query(
        "SELECT status FROM queue WHERE employee_id = :employeeId AND checked_at LIKE :date || 'T%' " +
            "ORDER BY created_at DESC, id DESC LIMIT 1",
    )
    suspend fun lastStatus(employeeId: String, date: String): String?

    @Query("SELECT MAX(created_at) FROM queue WHERE employee_id = :employeeId")
    suspend fun lastCreatedAt(employeeId: String): Long?

    @Query("SELECT COUNT(*) FROM queue WHERE executed_at IS NULL")
    fun observePending(): Flow<Int>
}
