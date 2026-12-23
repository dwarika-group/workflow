package workflow.attendance.domain.attendance

enum class PunchStatus {
    IN,
    OUT;

    fun next(): PunchStatus = if (this == IN) OUT else IN
}
