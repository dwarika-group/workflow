package com.workflow.device.data.local.db

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "faces", indices = [Index("employee_id")])
data class FaceEntity(
    @PrimaryKey(autoGenerate = true) @ColumnInfo(name = "id") val id: Long = 0,
    @ColumnInfo(name = "employee_id") val employeeId: String,
    @ColumnInfo(name = "embedding", typeAffinity = ColumnInfo.BLOB) val embedding: ByteArray,
    @ColumnInfo(name = "type") val type: String,
    @ColumnInfo(name = "created_at") val createdAt: Long,
    @ColumnInfo(name = "updated_at") val updatedAt: Long,
) {
    companion object {
        const val TYPE_SERVER = "SERVER"
        const val TYPE_LOCAL = "LOCAL"
        const val TYPE_SETUP = "SETUP"
    }
}

data class GalleryRow(
    @ColumnInfo(name = "employee_id") val employeeId: String,
    @ColumnInfo(name = "name") val employeeName: String,
    @ColumnInfo(name = "birth_date") val birthDate: String?,
    @ColumnInfo(name = "gender") val gender: String?,
    @ColumnInfo(name = "designation") val designation: String?,
    @ColumnInfo(name = "type") val type: String,
    @ColumnInfo(name = "embedding") val embedding: ByteArray,
)
