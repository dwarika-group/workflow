package workflow.attendance.data.screensaver

import android.content.Context
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import java.io.InputStream
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class ScreensaverFiles @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val root: File get() = File(context.filesDir, FOLDER).also { it.mkdirs() }

    fun file(data: String): File {
        require(ScreensaverPlan.FILE.matches(data)) { "Screensaver file name is not valid" }
        return File(root, data)
    }

    fun exists(data: String): Boolean = ScreensaverPlan.FILE.matches(data) && file(data).isFile

    fun write(data: String, input: InputStream) {
        val target = file(data)
        val temp = File(root, partial(data))
        try {
            temp.outputStream().use { output -> input.copyTo(output, BUFFER) }
            if (!temp.renameTo(target)) {
                target.delete()
                if (!temp.renameTo(target)) error("Screensaver file could not be saved")
            }
        } finally {
            temp.delete()
        }
    }

    fun delete(data: String) {
        if (ScreensaverPlan.FILE.matches(data)) file(data).delete()
    }

    fun deleteExcept(keep: Set<String>) {
        val names = keep + keep.map(::partial)
        root.listFiles().orEmpty().filter { it.name !in names }.forEach { it.delete() }
    }

    private fun partial(data: String) = "$data$PARTIAL"

    private companion object {
        const val FOLDER = "screensavers"
        const val PARTIAL = ".part"
        const val BUFFER = 64 * 1024
    }
}
