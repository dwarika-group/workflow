package workflow.attendance.data.face

import org.junit.Assert.assertEquals
import org.junit.Test

class LivenessBoxTest {
    @Test
    fun boxIsScaledAroundTheFaceCentre() {
        assertEquals(LivenessBox(405, 405, 675, 675), LivenessBox.of(1080, 1080, 490, 490, 100, 100, 2.7f))
    }

    @Test
    fun boxIsShiftedBackInsideTheFrame() {
        assertEquals(LivenessBox(0, 0, 400, 400), LivenessBox.of(1080, 1080, 0, 0, 100, 100, 4.0f))
    }

    @Test
    fun scaleShrinksWhenTheFaceIsTooBig() {
        assertEquals(LivenessBox(0, 0, 1079, 1079), LivenessBox.of(1080, 1080, 240, 240, 600, 600, 4.0f))
    }
}
