package com.workflow.device.data.local.db

import androidx.room.Dao
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Upsert
import kotlinx.coroutines.flow.Flow

@Dao
abstract class EmployeeDao {
    @Query("SELECT * FROM employees WHERE id = :id")
    abstract suspend fun get(id: String): EmployeeEntity?

    @Query("SELECT * FROM employees")
    abstract suspend fun getAll(): List<EmployeeEntity>

    @Query("SELECT * FROM employees")
    abstract fun observeAll(): Flow<List<EmployeeEntity>>

    @Upsert
    abstract suspend fun upsert(rows: List<EmployeeEntity>)

    @Query("DELETE FROM employees WHERE id IN (:ids)")
    abstract suspend fun delete(ids: List<String>)

    @Query("DELETE FROM employees")
    abstract suspend fun clear()

    @Query("UPDATE employees SET is_recognisable = :recognisable WHERE id = :id")
    abstract suspend fun setRecognisable(id: String, recognisable: Boolean)

    @Transaction
    open suspend fun put(row: EmployeeEntity, now: Long): EmployeeEntity {
        val old = get(row.id)
        if (old != null && old.sameContent(row)) return old
        return EmployeeReconciler.stamp(row, old, now).also { upsert(listOf(it)) }
    }

    @Transaction
    open suspend fun merge(rows: List<EmployeeEntity>, now: Long, insertOnly: Boolean = false) {
        val changed = rows.mapNotNull { row ->
            val old = get(row.id)
            when {
                old != null && insertOnly -> null
                old != null && old.sameContent(row) -> null
                else -> EmployeeReconciler.stamp(row, old, now)
            }
        }
        if (changed.isNotEmpty()) upsert(changed)
    }

    @Transaction
    open suspend fun reconcile(rows: List<EmployeeEntity>, now: Long): EmployeeReconciler.Plan {
        val plan = EmployeeReconciler.plan(getAll(), rows, now)
        if (plan.removedIds.isNotEmpty()) delete(plan.removedIds)
        if (plan.upserts.isNotEmpty()) upsert(plan.upserts)
        return plan
    }
}
