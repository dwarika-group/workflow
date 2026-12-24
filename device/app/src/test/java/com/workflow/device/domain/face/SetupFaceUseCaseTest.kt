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

    private fun person(server: Float, shared: Int, own: Float, index: Int): FloatArray {
        val vector = FloatArray(DIMENSIONS)
        vector[0] = server
        vector[shared] = sqrt(1f - server * server - own * own)
        vector[index] = own
        return vector
    }

    private fun anchor(index: Int) = SetupFrame(VectorCrop(person(0.85f, 1, 0.27f, index)), 0f, 0f, index.toDouble())

    private fun turned(index: Int, shared: Int = 1, real: Float = 1f) =
        SetupFrame(VectorCrop(person(0.55f, shared, 0.24f, index), real), 30f, 0f, index.toDouble())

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
        val result = useCase(entries)("emp-b", (1..19).map { frame(it) })
        assertTrue(result is SetupResult.Failed)
        assertTrue(saved.isEmpty())
    }

    @Test
    fun savesWhatItHasWhenThereAreFewerThanThirty() = runBlocking {
        assertEquals(SetupResult.Saved("emp-b", 24), useCase(entries)("emp-b", (1..24).map { frame(it) }))
        assertEquals(24, saved.getValue("emp-b").size)
    }

    @Test
    fun framesThatDoNotMatchTheServerPhotoAreRejected() = runBlocking {
        val frames = (1..40).map { frame(it, server = if (it <= 4) 0.85f else 0.40f) }
        assertTrue(useCase(entries)("emp-b", frames) is SetupResult.Failed)
    }

    @Test
    fun spoofedFramesAreRejected() = runBlocking {
        val frames = (1..40).map { frame(it, real = if (it <= 4) 1f else 0.1f) }
        assertTrue(useCase(entries)("emp-b", frames) is SetupResult.Failed)
    }

    @Test
    fun turnedFramesOfTheVerifiedPersonAreKept() = runBlocking {
        val frames = (10..21).map { anchor(it) } + (30..57).map { turned(it) }
        assertEquals(SetupResult.Saved("emp-b", 30), useCase(entries)("emp-b", frames))
    }

    @Test
    fun turnedFramesOfSomeoneElseAreRejected() = runBlocking {
        val frames = (10..21).map { anchor(it) } + (30..57).map { turned(it, shared = 2) }
        assertTrue(useCase(entries)("emp-b", frames) is SetupResult.Failed)
    }

    @Test
    fun tooFewFramesMatchingTheServerPhotoFails() = runBlocking {
        val frames = (10..13).map { anchor(it) } + (20..39).map { turned(it) }
        assertTrue(useCase(entries)("emp-b", frames) is SetupResult.Failed)
        assertTrue(saved.isEmpty())
    }

    @Test
    fun turnedFramesWithLowerRealScoresStillCount() = runBlocking {
        val frames = (10..21).map { anchor(it) } + (30..57).map { turned(it, real = 0.4f) }
        assertEquals(SetupResult.Saved("emp-b", 30), useCase(entries)("emp-b", frames))
    }

    @Test
    fun lowAverageRealScoreFails() = runBlocking {
        val frames = (1..50).map { frame(it, real = 0.35f) }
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
