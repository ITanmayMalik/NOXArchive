package com.tldr.workspace.feature.account.data

import android.content.ContentResolver
import android.graphics.Bitmap
import androidx.core.graphics.createBitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.Paint
import android.graphics.Rect
import android.net.Uri
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal const val PROFILE_PHOTO_MAX_LENGTH = 44_000
private const val MAX_INPUT_BYTES = 8 * 1024 * 1024
private const val PHOTO_SIZE = 256

/**
 * Reads only the selected file, limits decode memory, crops its center and strips metadata by re-encoding.
 * @param resolver Application content resolver with the picker-granted URI access.
 * @param uri User-selected image URI.
 * @return A bounded Base64 JPEG thumbnail suitable for account and membership records.
 */
internal suspend fun prepareProfilePhoto(resolver: ContentResolver, uri: Uri): String = withContext(Dispatchers.IO) {
    val sourceBytes = resolver.openInputStream(uri)?.use { it.readBytesBounded() }
        ?: throw IllegalArgumentException("Could not open that image.")
    val source = ImageDecoder.createSource(ByteBuffer.wrap(sourceBytes))
    val decoded = ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
        val width = info.size.width
        val height = info.size.height
        require(width > 0 && height > 0) { "Choose a valid image." }
        val ratio = minOf(1.0, 512.0 / maxOf(width, height))
        decoder.setTargetSize(maxOf(1, (width * ratio).toInt()), maxOf(1, (height * ratio).toInt()))
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
    }
    try { encodeProfilePhoto(decoded) } finally { decoded.recycle() }
}

/**
 * Rejects oversized files before decoding their image data.
 * @return Selected file bytes, at most eight MiB.
 */
private fun java.io.InputStream.readBytesBounded(): ByteArray {
    val output = ByteArrayOutputStream()
    val buffer = ByteArray(8192)
    while (true) {
        val read = read(buffer)
        if (read < 0) break
        require(output.size() + read <= MAX_INPUT_BYTES) { "Choose an image smaller than 8 MB." }
        output.write(buffer, 0, read)
    }
    return output.toByteArray()
}

/**
 * Creates a square RGB thumbnail, preserving orientation already resolved by ImageDecoder.
 * @param bitmap Decoded source image.
 * @return Base64 JPEG without location, EXIF or other source metadata.
 */
internal fun encodeProfilePhoto(bitmap: Bitmap): String {
    val output = createBitmap(PHOTO_SIZE, PHOTO_SIZE)
    try {
        val canvas = Canvas(output)
        canvas.drawColor(Color.WHITE)
        val side = minOf(bitmap.width, bitmap.height)
        val left = (bitmap.width - side) / 2
        val top = (bitmap.height - side) / 2
        canvas.drawBitmap(bitmap, Rect(left, top, left + side, top + side), Rect(0, 0, PHOTO_SIZE, PHOTO_SIZE), Paint(Paint.FILTER_BITMAP_FLAG))
        for (quality in listOf(85, 70, 55, 40)) {
            val bytes = ByteArrayOutputStream()
            check(output.compress(Bitmap.CompressFormat.JPEG, quality, bytes))
            val encoded = Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
            if (encoded.length <= PROFILE_PHOTO_MAX_LENGTH) return encoded
        }
        throw IllegalArgumentException("Choose a simpler image to use as your profile photo.")
    } finally { output.recycle() }
}

/**
 * Safely decodes only small, normalized avatar images received from membership records.
 * @param encoded Base64 JPEG, or null for the initials fallback.
 * @return Decoded thumbnail, or null for missing, oversized or malformed data.
 */
internal fun decodeProfilePhoto(encoded: String?): Bitmap? = runCatching {
    if (encoded == null || encoded.length > PROFILE_PHOTO_MAX_LENGTH || !encoded.startsWith("/9j/")) return null
    val bytes = Base64.decode(encoded, Base64.NO_WRAP)
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    if (bounds.outWidth !in 1..512 || bounds.outHeight !in 1..512) return null
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
}.getOrNull()
