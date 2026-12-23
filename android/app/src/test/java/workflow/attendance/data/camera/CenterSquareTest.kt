package workflow.attendance.data.camera

import org.junit.Assert.assertEquals
import org.junit.Test

class CenterSquareTest {
    @Test
    fun widerFrameIsCroppedHorizontallyFromTheCentre() {
        assertEquals(CenterSquare(420, 0, 1080), CenterSquare.of(1920, 1080))
    }

    @Test
    fun tallerFrameIsCroppedVerticallyFromTheCentre() {
        assertEquals(CenterSquare(0, 420, 1080), CenterSquare.of(1080, 1920))
    }

    @Test
    fun squareFrameIsKeptWhole() {
        assertEquals(CenterSquare(0, 0, 1080), CenterSquare.of(1080, 1080))
    }

    @Test
    fun smallerFrameUsesItsShorterSide() {
        assertEquals(CenterSquare(80, 0, 480), CenterSquare.of(640, 480))
    }
}
