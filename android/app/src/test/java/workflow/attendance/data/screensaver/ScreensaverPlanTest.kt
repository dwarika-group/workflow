package workflow.attendance.data.screensaver

import org.junit.Assert.assertEquals
import org.junit.Test

class ScreensaverPlanTest {
    private val a = "1".repeat(26) + ".mp4"
    private val b = "2".repeat(26) + ".mp4"
    private val c = "3".repeat(26) + ".mp4"

    @Test
    fun newScreensaversAreDownloaded() {
        val plan = ScreensaverPlan.of(emptyList(), listOf(ScreensaverItem("s1", "One", a), ScreensaverItem("s2", "Two", b)))
        assertEquals(listOf("s1", "s2"), plan.downloads.map { it.id })
        assertEquals(emptyList<Any>(), plan.updates)
        assertEquals(emptyList<Any>(), plan.removals)
    }

    @Test
    fun renamesKeepTheFile() {
        val stored = listOf(StoredScreensaver("s1", "One", a, true), StoredScreensaver("s2", "Two", b, true))
        val plan = ScreensaverPlan.of(stored, listOf(ScreensaverItem("s1", "First", a), ScreensaverItem("s2", "Two", b)))
        assertEquals(emptyList<Any>(), plan.downloads)
        assertEquals(listOf("s1"), plan.updates.map { it.id })
    }

    @Test
    fun changedOrMissingFilesAreDownloadedAgain() {
        val stored = listOf(StoredScreensaver("s1", "One", a, true), StoredScreensaver("s2", "Two", b, false))
        val plan = ScreensaverPlan.of(stored, listOf(ScreensaverItem("s1", "One", c), ScreensaverItem("s2", "Two", b)))
        assertEquals(listOf("s1", "s2"), plan.downloads.map { it.id })
        assertEquals(emptyList<Any>(), plan.updates)
    }

    @Test
    fun screensaversGoneFromTheServerAreRemoved() {
        val stored = listOf(StoredScreensaver("s1", "One", a, true), StoredScreensaver("s2", "Two", b, true))
        val plan = ScreensaverPlan.of(stored, listOf(ScreensaverItem("s2", "Two", b)))
        assertEquals(listOf("s1"), plan.removals.map { it.id })
        assertEquals(emptyList<Any>(), plan.updates)
    }

    @Test
    fun unsafeFileNamesAreIgnored() {
        val plan = ScreensaverPlan.of(emptyList(), listOf(ScreensaverItem("s1", "Bad", "../../x.mp4")))
        assertEquals(emptyList<Any>(), plan.downloads)
    }
}
