package com.workflow.device.data.local

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import com.workflow.device.data.local.db.EmployeeEntity
import com.workflow.device.data.local.db.EmployeeReconciler

class EmployeeReconcilerTest {
    private fun employee(id: String, name: String = "Name $id", photo: String = "") =
        EmployeeEntity(id = id, name = name, photo = photo)

    @Test
    fun removesRowsMissingFromIncomingList() {
        val plan = EmployeeReconciler.plan(listOf(employee("a"), employee("b")), listOf(employee("a")))
        assertEquals(listOf("b"), plan.removedIds)
    }

    @Test
    fun leavesUnchangedRowsAlone() {
        val stored = employee("a")
        val plan = EmployeeReconciler.plan(listOf(stored), listOf(employee("a")))
        assertTrue(plan.upserts.isEmpty())
        assertTrue(plan.photoChangedIds.isEmpty())
    }

    @Test
    fun changedRowTakesServerTimes() {
        val stored = employee("a").copy(createdAt = 1, updatedAt = 2)
        val incoming = employee("a", name = "Renamed").copy(createdAt = 1, updatedAt = 3)
        val plan = EmployeeReconciler.plan(listOf(stored), listOf(incoming))
        val row = plan.upserts.single()
        assertEquals(1L, row.createdAt)
        assertEquals(3L, row.updatedAt)
        assertTrue(plan.photoChangedIds.isEmpty())
    }

    @Test
    fun newPhotoIsReported() {
        val stored = employee("a", photo = "u1")
        val plan = EmployeeReconciler.plan(listOf(stored), listOf(employee("a", photo = "u2")))
        assertEquals("u2", plan.upserts.single().photo)
        assertEquals(listOf("a"), plan.photoChangedIds)
    }

    @Test
    fun newEmployeeKeepsServerTimes() {
        val incoming = employee("a", photo = "u1").copy(createdAt = 1, updatedAt = 2)
        val plan = EmployeeReconciler.plan(emptyList(), listOf(incoming))
        val row = plan.upserts.single()
        assertEquals(1L, row.createdAt)
        assertEquals(2L, row.updatedAt)
        assertEquals(listOf("a"), plan.photoChangedIds)
    }
}
