package com.workflow.device.domain.attendance

enum class PunchStatus {
    IN,
    OUT;

    fun next(): PunchStatus = if (this == IN) OUT else IN
}
