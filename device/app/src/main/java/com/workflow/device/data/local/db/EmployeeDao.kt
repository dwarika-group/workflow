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

    @Transaction
    open suspend fun put(row: EmployeeEntity): EmployeeEntity {
        val old = get(row.id)
        if (old == row) return old
        upsert(listOf(row))
        return row
    }

    @Transaction
    open suspend fun merge(rows: List<EmployeeEntity>, insertOnly: Boolean = false) {
        val changed = rows.mapNotNull { row ->
            val old = get(row.id)
            when {
                old != null && insertOnly -> null
                old == row -> null
                else -> row
            }
        }
        if (changed.isNotEmpty()) upsert(changed)
    }

    @Transaction
    open suspend fun reconcile(rows: List<EmployeeEntity>): EmployeeReconciler.Plan {
        val plan = EmployeeReconciler.plan(getAll(), rows)
        if (plan.removedIds.isNotEmpty()) delete(plan.removedIds)
        if (plan.upserts.isNotEmpty()) upsert(plan.upserts)
        return plan
    }
}
