package workflow.attendance.data.face

import android.os.Environment
import workflow.attendance.data.log.AppLog
import java.io.File
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class GalleryFiles @Inject constructor() {
    val root: File get() = File(Environment.getExternalStorageDirectory(), ROOT)

    fun available(): Boolean = Environment.isExternalStorageManager()

    fun serverPhoto(employeeId: String): File = File(employeeDir(employeeId), SERVER_PHOTO)

    fun capture(employeeId: String, millis: Long): File = File(captureDir(employeeId), "$millis$EXTENSION")

    fun captures(employeeId: String): List<Pair<Long, File>> =
        captureDir(employeeId).listFiles().orEmpty().mapNotNull { file ->
            file.name.removeSuffix(EXTENSION).takeIf { file.name.endsWith(EXTENSION) }?.toLongOrNull()?.let { it to file }
        }

    fun relative(file: File): String = file.relativeTo(root).path

    fun resolve(relativePath: String): File = File(root, relativePath)

    fun write(file: File, bytes: ByteArray) {
        ensureRoot()
        file.parentFile?.mkdirs()
        val temp = File(file.parentFile, "${file.name}.tmp")
        temp.writeBytes(bytes)
        if (!temp.renameTo(file)) {
            file.delete()
            if (!temp.renameTo(file)) error("Gallery file could not be saved")
        }
    }

    fun delete(relativePath: String) {
        resolve(relativePath).delete()
    }

    fun deleteEmployee(employeeId: String) {
        employeeDir(employeeId).deleteRecursively()
    }

    private fun employeeDir(employeeId: String): File {
        require(SAFE_ID.matches(employeeId)) { "Employee id is not a safe folder name" }
        return File(root, employeeId)
    }

    private fun captureDir(employeeId: String) = File(employeeDir(employeeId), CAPTURE_DIR)

    private fun ensureRoot() {
        val dir = root
        if (!dir.exists() && !dir.mkdirs()) AppLog.warn("Gallery folder could not be created")
        val marker = File(dir, NO_MEDIA)
        if (!marker.exists()) runCatching { marker.createNewFile() }
    }

    companion object {
        const val ROOT = ".attendance"
        const val SERVER_PHOTO = "photo.webp"
        const val CAPTURE_DIR = "capture"
        const val EXTENSION = ".webp"
        private const val NO_MEDIA = ".nomedia"
        private val SAFE_ID = Regex("^[A-Za-z0-9_-]{1,64}$")
    }
}
