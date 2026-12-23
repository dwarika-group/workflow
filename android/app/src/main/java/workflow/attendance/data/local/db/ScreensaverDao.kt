package workflow.attendance.data.local.db

import androidx.room.Dao
import androidx.room.Query
import androidx.room.Upsert
import kotlinx.coroutines.flow.Flow

@Dao
interface ScreensaverDao {
    @Query("SELECT * FROM screensavers ORDER BY created_at, id")
    fun observeAll(): Flow<List<ScreensaverEntity>>

    @Query("SELECT * FROM screensavers")
    suspend fun getAll(): List<ScreensaverEntity>

    @Query("SELECT * FROM screensavers WHERE id = :id")
    suspend fun get(id: String): ScreensaverEntity?

    @Upsert
    suspend fun upsert(row: ScreensaverEntity)

    @Query("UPDATE screensavers SET name = :name, updated_at = :at WHERE id = :id")
    suspend fun rename(id: String, name: String, at: Long)

    @Query("DELETE FROM screensavers WHERE id IN (:ids)")
    suspend fun delete(ids: List<String>)
}
