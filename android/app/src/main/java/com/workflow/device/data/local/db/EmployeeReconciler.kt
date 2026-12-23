package com.workflow.device.data.local.db

object EmployeeReconciler {
    data class Plan(
        val removedIds: List<String>,
        val upserts: List<EmployeeEntity>,
        val photoChangedIds: List<String>,
    )

    fun plan(existing: List<EmployeeEntity>, incoming: List<EmployeeEntity>, now: Long): Plan {
        val byId = existing.associateBy { it.id }
        val incomingIds = incoming.mapTo(HashSet()) { it.id }
        val upserts = mutableListOf<EmployeeEntity>()
        val photoChanged = mutableListOf<String>()
        incoming.forEach { row ->
            val old = byId[row.id]
            if (old != null && old.sameContent(row)) return@forEach
            upserts += stamp(row, old, now)
            if (old == null || old.photoUrl != row.photoUrl) photoChanged += row.id
        }
        return Plan(
            removedIds = existing.map { it.id }.filterNot { it in incomingIds },
            upserts = upserts,
            photoChangedIds = photoChanged,
        )
    }

    fun stamp(row: EmployeeEntity, old: EmployeeEntity?, now: Long): EmployeeEntity = row.copy(
        isRecognisable = if (old != null && old.photoUrl == row.photoUrl) old.isRecognisable else row.isRecognisable,
        createdAt = old?.createdAt ?: now,
        updatedAt = now,
    )
}
