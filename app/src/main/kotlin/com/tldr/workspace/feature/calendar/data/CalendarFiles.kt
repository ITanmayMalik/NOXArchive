package com.tldr.workspace.feature.calendar.data

import android.content.ContentResolver
import android.net.Uri
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Reads one explicit calendar file off the main thread with a byte cap. @param resolver Document provider. @param uri Chosen file. @param limit Account byte limit. @return Parsed items and warnings. */
internal suspend fun readCalendar(resolver: ContentResolver, uri: Uri, limit: Int): CalendarFile = withContext(Dispatchers.IO) {
    val bytes = resolver.openInputStream(uri)?.use { input ->
        val output = java.io.ByteArrayOutputStream(); val buffer = ByteArray(8192)
        while (true) { val count = input.read(buffer); if (count < 0) break; require(output.size() + count <= limit) { "Calendar exceeds your per-file import limit." }; output.write(buffer, 0, count) }; output.toByteArray()
    } ?: throw IOException("This calendar could not be opened.")
    parseCalendar(Charsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes)).toString(), limit)
}

/** Writes the requested export off the main thread. @param resolver Document provider. @param uri Explicit destination. @param content Calendar snapshot. */
internal suspend fun writeCalendar(resolver: ContentResolver, uri: Uri, content: String) = withContext(Dispatchers.IO) {
    val output = resolver.openOutputStream(uri, "wt") ?: throw IOException("This destination could not be opened.")
    output.use { it.write(content.toByteArray(Charsets.UTF_8)) }
}
