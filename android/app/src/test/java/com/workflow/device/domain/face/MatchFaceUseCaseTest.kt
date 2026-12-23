package com.workflow.device.domain.face

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.cos
import kotlin.math.sin

class MatchFaceUseCaseTest {
    private class VectorCrop(val vector: FloatArray) : FaceCrop

    private fun vector(angle: Double) = floatArrayOf(cos(angle).toFloat(), sin(angle).toFloat())

    private fun similarity(target: Double) = Math.acos(target)

    private fun face(vector: FloatArray) = CapturedFace(vector)

    private val liveness = object : LivenessCheck {
        override fun realScore(crop: FaceCrop) = 1f
    }

    private fun gallery(entries: List<GalleryEntry>) = object : FaceGallery {
        override suspend fun entries() = entries
        override suspend fun addLearned(employeeId: String, face: CapturedFace, at: Instant) = Unit
    }

    @Test
    fun cosineOfIdenticalVectorsIsOne() {
        assertEquals(1.0, MatchFaceUseCase.cosine(floatArrayOf(1f, 2f), floatArrayOf(2f, 4f)), 1e-6)
    }

    @Test
    fun confidenceIsBetweenZeroAndOne() {
        assertEquals(0.0, MatchFaceUseCase.confidence(floatArrayOf(1f, 0f), floatArrayOf(-1f, 0f)), 1e-6)
        assertEquals(1.0, MatchFaceUseCase.confidence(floatArrayOf(1f, 0f), floatArrayOf(3f, 0f)), 1e-6)
    }

    @Test
    fun frameScoreIsBestEmployeeAcrossPhotos() {
        val entries = listOf(
            GalleryEntry("a", "Asha", listOf(vector(similarity(0.3)), vector(similarity(0.8)))),
            GalleryEntry("b", "Bina", listOf(vector(similarity(0.6)))),
        )
        val score = MatchFaceUseCase.score(face(vector(0.0)), entries)!!
        assertEquals("a", score.entry.employeeId)
        assertEquals(0.8, score.confidence, 1e-4)
    }

    @Test
    fun highestFrameWins() {
        val entries = listOf(
            GalleryEntry("a", "Asha", listOf(vector(similarity(0.8)))),
            GalleryEntry("b", "Bina", listOf(vector(-similarity(0.9)))),
        )
        val winner = face(vector(0.0))
        val scores = listOf(face(vector(similarity(0.2))), winner).map { MatchFaceUseCase.score(it, entries) }
        val result = MatchFaceUseCase.decide(scores) as MatchResult.Match
        assertEquals("b", result.employeeId)
        assertEquals("Bina", result.employeeName)
        assertEquals(0.9, result.confidence, 1e-4)
        assertSame(winner, result.face)
    }

    @Test
    fun rejectsBelowPersonalThreshold() {
        val photos = List(100) { vector(similarity(0.7)) }
        val scores = listOf(MatchFaceUseCase.score(face(vector(0.0)), listOf(GalleryEntry("a", "Asha", photos))))
        assertTrue(MatchFaceUseCase.decide(scores) is MatchResult.NoMatch)
    }

    @Test
    fun acceptsAtThresholdWithOnePhoto() {
        val entries = listOf(GalleryEntry("a", "Asha", listOf(vector(similarity(0.51)))))
        assertTrue(MatchFaceUseCase.decide(listOf(MatchFaceUseCase.score(face(vector(0.0)), entries))) is MatchResult.Match)
    }

    @Test
    fun emptyGalleryIsNoMatch() {
        assertEquals(MatchResult.NoMatch(null), MatchFaceUseCase.decide(listOf(MatchFaceUseCase.score(face(vector(0.0)), emptyList()))))
    }

    @Test
    fun failedFramesAreSkipped() = runBlocking {
        val entries = listOf(GalleryEntry("a", "Asha", listOf(vector(0.0))))
        val encoder = object : FaceEncoder {
            override fun embed(crop: FaceCrop) = (crop as VectorCrop).vector.takeIf { it[0] > 0.5f }
        }
        val scan = MatchFaceUseCase(gallery(entries), encoder, liveness, List(2) { Dispatchers.Default }).start(this)
        scan.add(VectorCrop(floatArrayOf(-1f, 0f)))
        scan.add(VectorCrop(vector(0.0)))
        assertTrue(scan.result() is MatchResult.Match)
    }

    @Test
    fun eachFrameStartsOnItsOwnWorkerWhenAdded() = runBlocking {
        val executors = List(ScanPolicy.WORKERS) { index ->
            Executors.newSingleThreadExecutor { Thread(it, "worker-${index + 1}") }
        }
        val threads = Collections.synchronizedList(mutableListOf<String>())
        val firstStarted = CountDownLatch(1)
        val encoder = object : FaceEncoder {
            override fun embed(crop: FaceCrop): FloatArray {
                threads += Thread.currentThread().name.substringBefore(" @")
                firstStarted.countDown()
                return (crop as VectorCrop).vector
            }
        }
        val entries = listOf(GalleryEntry("a", "Asha", listOf(vector(0.0))))
        val useCase = MatchFaceUseCase(gallery(entries), encoder, liveness, executors.map { it.asCoroutineDispatcher() })
        val scan = useCase.start(this)
        scan.add(VectorCrop(vector(0.0)))
        assertTrue(firstStarted.await(5, TimeUnit.SECONDS))
        repeat(ScanPolicy.FRAMES - 1) { scan.add(VectorCrop(vector((it + 1) * 0.05))) }
        val result = scan.result()
        executors.forEach { it.shutdown() }
        assertTrue(result is MatchResult.Match)
        assertEquals("worker-1", threads.first())
        assertEquals(List(ScanPolicy.FRAMES) { "worker-${it + 1}" }.toSet(), threads.toSet())
    }

    @Test
    fun cancelledScanStopsItsFrames() = runBlocking {
        val entries = listOf(GalleryEntry("a", "Asha", listOf(vector(0.0))))
        val encoder = object : FaceEncoder {
            override fun embed(crop: FaceCrop) = (crop as VectorCrop).vector
        }
        val scan = MatchFaceUseCase(gallery(entries), encoder, liveness, List(ScanPolicy.WORKERS) { Dispatchers.Default }).start(this)
        scan.add(VectorCrop(vector(0.0)))
        scan.cancel()
        assertTrue(runCatching { scan.result() }.isFailure)
    }
}
