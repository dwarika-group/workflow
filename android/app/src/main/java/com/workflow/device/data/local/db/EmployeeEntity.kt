package com.workflow.device.data.local.db

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "employees")
data class EmployeeEntity(
    @PrimaryKey @ColumnInfo(name = "id") val id: String,
    @ColumnInfo(name = "name") val name: String,
    @ColumnInfo(name = "phone_code") val phoneCode: String = "",
    @ColumnInfo(name = "phone") val phone: String = "",
    @ColumnInfo(name = "designation") val designation: String? = null,
    @ColumnInfo(name = "department") val department: String? = null,
    @ColumnInfo(name = "email") val email: String? = null,
    @ColumnInfo(name = "start_time") val startTime: String = "",
    @ColumnInfo(name = "avatar") val avatar: String? = null,
    @ColumnInfo(name = "photo_url") val photoUrl: String = "",
    @ColumnInfo(name = "activity") val activity: String? = null,
    @ColumnInfo(name = "permissions") val permissions: String = "[]",
    @ColumnInfo(name = "working_hours") val workingHours: Int = DEFAULT_WORKING_HOURS,
    @ColumnInfo(name = "break_duration") val breakDuration: Int = DEFAULT_BREAK_DURATION,
    @ColumnInfo(name = "gender") val gender: String? = null,
    @ColumnInfo(name = "qualification") val qualification: String? = null,
    @ColumnInfo(name = "blood_group") val bloodGroup: String? = null,
    @ColumnInfo(name = "marital_status") val maritalStatus: String? = null,
    @ColumnInfo(name = "nationality") val nationality: String? = null,
    @ColumnInfo(name = "religion") val religion: String? = null,
    @ColumnInfo(name = "is_owner") val isOwner: Boolean = false,
    @ColumnInfo(name = "is_deleted") val isDeleted: Boolean = false,
    @ColumnInfo(name = "is_recognisable") val isRecognisable: Boolean = false,
    @ColumnInfo(name = "birth_date") val birthDate: String? = null,
    @ColumnInfo(name = "registered_on") val registeredOn: String? = null,
    @ColumnInfo(name = "created_at") val createdAt: Long = 0,
    @ColumnInfo(name = "updated_at") val updatedAt: Long = 0,
) {
    fun sameContent(other: EmployeeEntity): Boolean = withoutLocalFields() == other.withoutLocalFields()

    private fun withoutLocalFields() = copy(isRecognisable = false, createdAt = 0, updatedAt = 0)

    companion object {
        const val DEFAULT_WORKING_HOURS = 9
        const val DEFAULT_BREAK_DURATION = 60
    }
}
