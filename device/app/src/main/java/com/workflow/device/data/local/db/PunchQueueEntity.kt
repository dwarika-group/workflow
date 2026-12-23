package com.workflow.device.data.local.db

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "queue",
    indices = [Index("executed_at", "created_at"), Index("employee_id", "created_at")],
)
data class PunchQueueEntity(
    @PrimaryKey(autoGenerate = true) @ColumnInfo(name = "id") val id: Long = 0,
    @ColumnInfo(name = "employee_id") val employeeId: String,
    @ColumnInfo(name = "status") val status: String,
    @ColumnInfo(name = "checked_at") val checkedAt: String,
    @ColumnInfo(name = "executed_at") val executedAt: Long? = null,
    @ColumnInfo(name = "created_at") val createdAt: Long,
    @ColumnInfo(name = "updated_at") val updatedAt: Long,
)
