package io.github.vivekx01.kharchapaani

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.IOException

object Pictures {
    /**
     * Adds a PNG to the gallery. Android 10 and newer allow this without any
     * permission. Returns false on older versions, which do not.
     */
    fun save(context: Context, name: String, png: ByteArray): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, name)
            put(MediaStore.Images.Media.MIME_TYPE, "image/png")
            put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/KharchaPaani")
        }
        val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
            ?: throw IOException("Could not create the picture")
        try {
            val out = resolver.openOutputStream(uri) ?: throw IOException("Could not open the picture")
            out.use { it.write(png) }
        } catch (e: IOException) {
            resolver.delete(uri, null, null)
            throw e
        }
        return true
    }
}
