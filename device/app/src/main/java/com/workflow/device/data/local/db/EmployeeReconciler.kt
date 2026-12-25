package com.workflow.device.data.local.db

object EmployeeReconciler {
    data class Plan(
        val removedIds: List<String>,
        val upserts: List<EmployeeEntity>,
        val photoChangedIds: List<String>,
    )

    fun plan(existing: List<EmployeeEntity>, incoming: List<EmployeeEntity>): Plan {
        val byId = existing.associateBy { it.id }
        val incomingIds = incoming.mapTo(HashSet()) { it.id }
        val upserts = mutableListOf<EmployeeEntity>()
        val photoChanged = mutableListOf<String>()
        incoming.forEach { row ->
            val old = byId[row.id]
            if (old == row) return@forEach
            upserts += row
            if (old == null || old.photo != row.photo) photoChanged += row.id
        }
        return Plan(
            removedIds = existing.map { it.id }.filterNot { it in incomingIds },
            upserts = upserts,
            photoChangedIds = photoChanged,
        )
    }
}
