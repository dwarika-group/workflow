package com.workflow.device.data.local

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import com.workflow.device.data.local.db.EmployeeEntity
import com.workflow.device.data.local.db.EmployeeReconciler

class EmployeeReconcilerTest {
    private fun employee(id: String, name: String = "Name $id", photo: String = "") =
        EmployeeEntity(id = id, name = name, photoUrl = photo)

    @Test
    fun removesRowsMissingFromIncomingList() {
        val plan = EmployeeReconciler.plan(listOf(employee("a"), employee("b")), listOf(employee("a")), now = 10)
        assertEquals(listOf("b"), plan.removedIds)
    }

    @Test
    fun leavesUnchangedRowsAlone() {
        val stored = employee("a").copy(createdAt = 1, updatedAt = 2, isRecognisable = true)
        val plan = EmployeeReconciler.plan(listOf(stored), listOf(employee("a")), now = 10)
        assertTrue(plan.upserts.isEmpty())
        assertTrue(plan.photoChangedIds.isEmpty())
    }

    @Test
    fun changedRowKeepsCreatedAtAndBumpsUpdatedAt() {
        val stored = employee("a").copy(createdAt = 1, updatedAt = 2, isRecognisable = true)
        val plan = EmployeeReconciler.plan(listOf(stored), listOf(employee("a", name = "Renamed")), now = 10)
        val row = plan.upserts.single()
        assertEquals(1L, row.createdAt)
        assertEquals(10L, row.updatedAt)
        assertEquals(true, row.isRecognisable)
        assertTrue(plan.photoChangedIds.isEmpty())
    }

    @Test
    fun newPhotoResetsRecognisableAndIsReported() {
        val stored = employee("a", photo = "u1").copy(isRecognisable = true)
        val plan = EmployeeReconciler.plan(listOf(stored), listOf(employee("a", photo = "u2")), now = 10)
        assertEquals(false, plan.upserts.single().isRecognisable)
        assertEquals(listOf("a"), plan.photoChangedIds)
    }

    @Test
    fun newEmployeeIsStampedWithNow() {
        val plan = EmployeeReconciler.plan(emptyList(), listOf(employee("a", photo = "u1")), now = 10)
        val row = plan.upserts.single()
        assertEquals(10L, row.createdAt)
        assertEquals(10L, row.updatedAt)
        assertEquals(listOf("a"), plan.photoChangedIds)
    }
}
