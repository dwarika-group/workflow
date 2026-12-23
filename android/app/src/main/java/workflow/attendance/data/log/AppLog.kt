package workflow.attendance.data.log

import android.util.Log

object AppLog {
    private const val TAG = "Attendance"

    fun info(message: String) {
        Log.i(TAG, message)
    }

    fun warn(message: String, error: Throwable? = null) {
        Log.w(TAG, if (error == null) message else "$message (${error.javaClass.simpleName}: ${error.message})")
    }
}
