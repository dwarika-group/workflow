package workflow.attendance.data.local.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface FaceDao {
    @Query(
        "SELECT s.employee_id, e.name, e.birth_date, e.gender, s.embedding FROM faces s " +
            "JOIN employees e ON e.id = s.employee_id " +
            "WHERE e.is_deleted = 0 AND e.is_recognisable = 1 AND " +
            "EXISTS (SELECT 1 FROM faces a WHERE a.employee_id = s.employee_id AND a.type = 'SERVER')",
    )
    fun observeGallery(): Flow<List<GalleryRow>>

    @Query("SELECT * FROM faces WHERE employee_id = :employeeId AND type = 'LOCAL'")
    suspend fun learned(employeeId: String): List<FaceEntity>

    @Query("SELECT data FROM faces WHERE employee_id = :employeeId")
    suspend fun paths(employeeId: String): List<String>

    @Query("SELECT COUNT(*) FROM faces WHERE employee_id = :employeeId AND type = 'SERVER'")
    suspend fun serverCount(employeeId: String): Int

    @Insert
    suspend fun insert(row: FaceEntity): Long

    @Query("DELETE FROM faces WHERE id IN (:ids)")
    suspend fun delete(ids: List<Long>)

    @Query("DELETE FROM faces WHERE employee_id = :employeeId AND type = 'SERVER'")
    suspend fun deleteServer(employeeId: String)

    @Query("DELETE FROM faces WHERE employee_id = :employeeId")
    suspend fun deleteEmployee(employeeId: String)
}
