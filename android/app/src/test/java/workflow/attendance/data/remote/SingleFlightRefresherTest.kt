package workflow.attendance.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import workflow.attendance.data.remote.auth.SingleFlightRefresher
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

class SingleFlightRefresherTest {
    @Test
    fun parallelFailuresRefreshOnce() {
        var token = "old"
        val calls = AtomicInteger()
        val refresher = SingleFlightRefresher(currentToken = { token }) {
            calls.incrementAndGet()
            Thread.sleep(50)
            token = "new"
            token
        }
        val pool = Executors.newFixedThreadPool(8)
        val start = CountDownLatch(1)
        val results = (1..8).map { pool.submit<String?> { start.await(); refresher.tokenAfter("old") } }
        start.countDown()
        val tokens = results.map { it.get(5, TimeUnit.SECONDS) }
        pool.shutdown()
        assertEquals(1, calls.get())
        assertEquals(List(8) { "new" }, tokens)
    }

    @Test
    fun returnsNullWhenUnpaired() {
        val refresher = SingleFlightRefresher(currentToken = { null }) { error("must not refresh") }
        assertNull(refresher.tokenAfter("old"))
    }

    @Test
    fun failedRefreshReturnsNull() {
        val refresher = SingleFlightRefresher(currentToken = { "old" }) { null }
        assertNull(refresher.tokenAfter("old"))
    }
}
