package com.workflow.device.data.face

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import dagger.hilt.android.qualifiers.ApplicationContext
import com.workflow.device.data.log.AppLog
import java.io.File
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AvatarFiles @Inject constructor(
    @ApplicationContext context: Context,
) {
    private val root = File(context.filesDir, FOLDER)

    fun file(employeeId: String): File? = path(employeeId)?.takeIf { it.isFile }

    fun save(employeeId: String, photo: ByteArray) {
        val target = path(employeeId) ?: return
        val source = BitmapFactory.decodeByteArray(photo, 0, photo.size) ?: return
        val side = minOf(source.width, source.height)
        val square = Bitmap.createBitmap(source, (source.width - side) / 2, (source.height - side) / 2, side, side)
        val avatar = Bitmap.createScaledBitmap(square, SIZE, SIZE, true)
        root.mkdirs()
        val temp = File(root, "${target.name}$PARTIAL")
        temp.outputStream().use { avatar.compress(Bitmap.CompressFormat.WEBP_LOSSY, QUALITY, it) }
        if (!temp.renameTo(target)) {
            target.delete()
            temp.renameTo(target)
        }
        listOf(avatar, square, source).distinct().forEach { it.recycle() }
        AppLog.info("Avatar saved for $employeeId, ${target.length() / 1024} KB")
    }

    fun delete(employeeId: String) {
        if (path(employeeId)?.delete() == true) AppLog.info("Avatar deleted for $employeeId")
    }

    private fun path(employeeId: String): File? =
        employeeId.takeIf { ID.matches(it) }?.let { File(root, "$it.webp") }

    private companion object {
        const val FOLDER = "avatars"
        const val SIZE = 128
        const val QUALITY = 85
        const val PARTIAL = ".partial"
        val ID = Regex("^[A-Za-z0-9_-]{1,64}$")
    }
}
