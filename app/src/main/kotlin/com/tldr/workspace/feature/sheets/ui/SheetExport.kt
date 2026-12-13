package com.tldr.workspace.feature.sheets.ui

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import com.tldr.workspace.feature.sheets.data.parseDelimited
import androidx.core.content.FileProvider
import com.tldr.workspace.feature.notes.data.noteExportFileName
import com.tldr.workspace.feature.sheets.data.Sheet
import com.tldr.workspace.feature.sheets.data.toCsv
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Writes the sheet's computed values to a temporary CSV file and opens the Android share sheet. */
internal suspend fun shareSheetCsv(context: Context, title: String, sheet: Sheet) {
    val file = withContext(Dispatchers.IO) {
        val cache = File(context.cacheDir, "note-exports").apply { mkdirs() }
        File.createTempFile("sheet-", ".csv", cache).also { it.writeText(sheet.toCsv()) }
    }
    val name = noteExportFileName(title) + ".csv"
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.attachments", file, name)
    val send = Intent(Intent.ACTION_SEND).apply {
        type = "text/csv"
        putExtra(Intent.EXTRA_STREAM, uri)
        putExtra(Intent.EXTRA_SUBJECT, title)
        clipData = ClipData.newRawUri(title, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(send, null))
}

private const val MAX_CSV_BYTES = 2 * 1024 * 1024

/** @return The file's name and rows, or null when it can't be read or is too large. */
internal suspend fun readCsvFile(context: Context, uri: Uri): Pair<String, List<List<String>>>? = withContext(Dispatchers.IO) {
    runCatching {
        val resolver = context.contentResolver
        val name = resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
            if (it.moveToFirst()) it.getString(0) else null
        }.orEmpty()
        val bytes = resolver.openInputStream(uri)!!.use { stream ->
            val buffer = java.io.ByteArrayOutputStream()
            val chunk = ByteArray(64 * 1024)
            while (true) {
                val count = stream.read(chunk)
                if (count < 0) break
                require(buffer.size() + count <= MAX_CSV_BYTES)
                buffer.write(chunk, 0, count)
            }
            buffer.toByteArray()
        }
        name.substringBeforeLast('.') to parseDelimited(bytes.toString(Charsets.UTF_8).removePrefix("\uFEFF"), ',')
    }.getOrNull()
}
