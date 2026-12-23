package com.workflow.device.domain.face

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class GalleryPolicyTest {
    private fun learned(count: Int) = (1..count).map { LearnedPhoto(id = it.toLong(), createdAt = 1_000L + it) }

    @Test
    fun capIsNinetyNineLearnedPlusOneServer() {
        assertEquals(99, GalleryPolicy.MAX_LEARNED)
        assertEquals(100, GalleryPolicy.MAX_LEARNED + GalleryPolicy.SERVER_PHOTOS)
    }

    @Test
    fun nothingEvictedBelowCap() {
        assertTrue(GalleryPolicy.evictionsBeforeAdding(learned(98)).isEmpty())
    }

    @Test
    fun oldestLearnedEvictedWhenFull() {
        val evicted = GalleryPolicy.evictionsBeforeAdding(learned(99).shuffled())
        assertEquals(listOf(1L), evicted.map { it.id })
    }

    @Test
    fun overfullGalleryShrinksBackToCap() {
        val evicted = GalleryPolicy.evictionsBeforeAdding(learned(101))
        assertEquals(listOf(1L, 2L, 3L), evicted.map { it.id })
    }
}
