package workflow.attendance.domain.system

interface PermissionStatus {
    fun missing(): List<AppPermission>
}
