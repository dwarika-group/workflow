package com.workflow.device.domain.face

object GalleryPolicy {
    const val SERVER_PHOTOS = 1
    const val SETUP_PHOTOS = 30
    const val MAX_LEARNED = ThresholdPolicy.MAX_PHOTOS - SERVER_PHOTOS - SETUP_PHOTOS

    fun evictionsBeforeAdding(learned: List<LearnedPhoto>): List<LearnedPhoto> {
        val excess = learned.size + 1 - MAX_LEARNED
        if (excess <= 0) return emptyList()
        return learned.sortedWith(compareBy<LearnedPhoto> { it.createdAt }.thenBy { it.id }).take(excess)
    }
}

data class LearnedPhoto(
    val id: Long,
    val createdAt: Long,
)
