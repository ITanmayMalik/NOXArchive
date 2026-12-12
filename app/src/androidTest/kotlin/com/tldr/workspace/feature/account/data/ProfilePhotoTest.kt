package com.tldr.workspace.feature.account.data

import android.graphics.Bitmap
import androidx.core.graphics.createBitmap
import android.graphics.Color
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ProfilePhotoTest {
    /** Keeps thumbnails bounded, square and metadata-free while preserving the caller's source bitmap. */
    @Test
    fun normalizationProducesSmallJpegAndLeavesSourceUsable() {
        val source = createBitmap(480, 800)
        try {
            source.eraseColor(Color.rgb(40, 90, 160))
            val encoded = encodeProfilePhoto(source)
            assertTrue(encoded.startsWith("/9j/"))
            assertTrue(encoded.length <= PROFILE_PHOTO_MAX_LENGTH)
            val result = checkNotNull(decodeProfilePhoto(encoded))
            try { assertEquals(256, result.width); assertEquals(256, result.height) } finally { result.recycle() }
            assertEquals(480, source.width)
        } finally { source.recycle() }
    }

    /** Malformed or oversized member images always use the initials fallback rather than decoding unbounded pixels. */
    @Test
    fun invalidImagesFallBackSafely() {
        assertNull(decodeProfilePhoto(null))
        assertNull(decodeProfilePhoto("https://example.invalid/avatar.jpg"))
        assertNull(decodeProfilePhoto("/9j/not-a-real-image"))
        assertNull(decodeProfilePhoto("/9j/" + "a".repeat(PROFILE_PHOTO_MAX_LENGTH)))
    }
}
