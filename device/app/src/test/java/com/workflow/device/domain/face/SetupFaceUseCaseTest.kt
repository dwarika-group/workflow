package com.workflow.device.domain.face

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset
import kotlin.math.sqrt

class SetupFaceUseCaseTest {
    private class VectorCrop(val vector: FloatArray, val real: Float = 1f) : FaceCrop

    private val saved = mutableMapOf<String, List<CapturedFace>>()

    private val store = object : FaceSetupStore {
        override suspend fun saveSetup(employeeId: String, faces: List<CapturedFace>, at: Instant) {
            saved[employeeId] = faces
        }
    }

    private val encoder = object : FaceEncoder {
        override fun embed(crop: FaceCrop) = (crop as VectorCrop).vector
    }

    private val liveness = object : LivenessCheck {
        override fun realScore(crop: FaceCrop) = (crop as VectorCrop).real
    }

    private fun axis(index: Int) = FloatArray(DIMENSIONS).also { it[index] = 1f }

    private fun blend(server: Float, index: Int): FloatArray {
        val vector = FloatArray(DIMENSIONS)
        vector[0] = server
        vector[index] = sqrt(1f - server * server)
        return vector
    }

    private fun frame(index: Int, server: Float = 0.85f, real: Float = 1f) =
        SetupFrame(VectorCrop(blend(server, index), real), listOf(0f, 20f, -20f, 0f, 0f)[index % 5], listOf(0f, 0f, 0f, 20f, -20f)[index % 5], index.toDouble())

    private fun useCase(entries: List<GalleryEntry>) = SetupFaceUseCase(
        object : FaceGallery {
            override suspend fun entries() = entries
            override suspend fun addLearned(employeeId: String, face: CapturedFace, at: Instant) = Unit
        },
        store,
        encoder,
        liveness,
        Clock.fixed(Instant.parse("2026-12-24T00:00:00Z"), ZoneOffset.UTC),
        List(3) { Dispatchers.Default },
    )

    private val entries = listOf(GalleryEntry("emp-b", "Bina", listOf(axis(0)), setup = false))

    @Test
    fun savesTheBestThirtyGoodFrames() = runBlocking {
        val result = useCase(entries)("emp-b", (1..50).map { frame(it) })
        assertEquals(SetupResult.Saved("emp-b", 30), result)
        assertEquals(30, saved.getValue("emp-b").size)
    }

    @Test
    fun failsWithTooFewGoodFrames() = runBlocking {
        val result = useCase(entries)("emp-b", (1..20).map { frame(it) })
        assertTrue(result is SetupResult.Failed)
        assertTrue(saved.isEmpty())
    }

    @Test
    fun framesThatDoNotMatchTheServerPhotoAreRejected() = runBlocking {
        val frames = (1..40).map { frame(it, server = if (it <= 20) 0.85f else 0.40f) }
        assertTrue(useCase(entries)("emp-b", frames) is SetupResult.Failed)
    }

    @Test
    fun spoofedFramesAreRejected() = runBlocking {
        val frames = (1..40).map { frame(it, real = if (it <= 20) 1f else 0.1f) }
        assertTrue(useCase(entries)("emp-b", frames) is SetupResult.Failed)
    }

    @Test
    fun unknownEmployeeFails() = runBlocking {
        assertTrue(useCase(entries)("emp-x", (1..50).map { frame(it) }) is SetupResult.Failed)
    }

    private companion object {
        const val DIMENSIONS = 64
    }
}
