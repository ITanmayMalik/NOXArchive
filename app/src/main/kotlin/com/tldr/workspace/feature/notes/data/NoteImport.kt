package com.tldr.workspace.feature.notes.data

import android.content.ContentResolver
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Xml
import androidx.core.text.HtmlCompat
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.nio.ByteBuffer
import java.util.Locale
import java.util.zip.ZipInputStream
import org.xmlpull.v1.XmlPullParser

internal object NoteImport {
    const val DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    private const val MAX_BYTES = 8 * 1024 * 1024
    private const val WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    data class Document(val title: String, val body: String, val taskCsv: Boolean = false, val fileBytes: Long = 0)

    /**
     * Reads an Android document provider file as a plain-text note.
     *
     * @param resolver Resolver that holds access to the selected file.
     * @param uri URI provided by the Android picker or share sheet.
     * @param limit Maximum decoded note bytes for the account plan.
     * @param fileLimit Largest accepted source file for the account plan.
     * @return The source file name and extracted text.
     */
    fun read(resolver: ContentResolver, uri: Uri, limit: Int = 8_000_000, fileLimit: Long = MAX_BYTES.toLong()): Document {
        val columns = arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        val (displayName, size) = resolver.query(uri, columns, null, null, null)?.use {
            if (it.moveToFirst()) it.getString(0) to (if (it.isNull(1)) 0L else it.getLong(1)) else null
        } ?: (null to 0L)
        val name = displayName ?: "Imported note"
        val type = resolver.getType(uri)
        val extension = name.substringAfterLast('.', "").lowercase(Locale.ROOT)
        val word = extension == "docx" || type == DOCX
        val html = extension in setOf("html", "htm") || type == "text/html"
        val plain = extension in setOf("txt", "md", "markdown") ||
            type in setOf("text/plain", "text/markdown", "text/x-markdown")
        val csv = extension == "csv" || type in setOf("text/csv", "text/comma-separated-values")
        if (!word && !plain && !html && !csv) throw IOException("Choose a DOCX, TXT, Markdown, HTML, or task CSV file.")
        val fileError = "This plan allows ${fileLimit / 1_000_000} MB per file."
        if (size > fileLimit) throw IOException(fileError)
        val input = resolver.openInputStream(uri) ?: throw IOException("This file could not be opened.")
        var sourceBytes = size
        val decoded = if (word) input.use { extractWord(it) }
        else {
            // Text over 16 MB can never fit a note, so it is refused without loading it all.
            val bytes = input.use { readLimited(it, minOf(fileLimit, 2L * MAX_BYTES).toInt()) }
            sourceBytes = bytes.size.toLong()
            val encoding = when {
                bytes.size >= 2 && bytes[0] == 0xff.toByte() && bytes[1] == 0xfe.toByte() -> Charsets.UTF_16LE
                bytes.size >= 2 && bytes[0] == 0xfe.toByte() && bytes[1] == 0xff.toByte() -> Charsets.UTF_16BE
                else -> Charsets.UTF_8
            }
            encoding.newDecoder().decode(ByteBuffer.wrap(bytes)).toString()
        }
        val raw = decoded.removePrefix("\uFEFF")
        val body = if (html) HtmlCompat.fromHtml(raw, HtmlCompat.FROM_HTML_MODE_COMPACT).toString().trim() else raw
        if (body.isBlank()) throw IOException("This file has no importable text.")
        if (body.toByteArray(Charsets.UTF_8).size > limit) throw IOException("Content exceeds the ${limit / 1_000_000} MB per-note limit.")
        return Document(name, body, csv, sourceBytes)
    }

    /**
     * Reads a stream while enforcing a byte limit.
     *
     * @param input The open stream to read.
     * @param limit The largest accepted byte count.
     * @return The bytes read from the stream.
     */
    private fun readLimited(input: InputStream, limit: Int): ByteArray {
        val output = ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        while (true) {
            val count = input.read(buffer)
            if (count == -1) break
            if (output.size() + count > limit) throw IOException("The file exceeds the ${limit / 1_000_000} MB import limit.")
            output.write(buffer, 0, count)
        }
        return output.toByteArray()
    }

    /**
     * Extracts the main document body from a DOCX archive.
     *
     * @param input The compressed DOCX file.
     * @return Plain text from the main Word document body.
     */
    private fun extractWord(input: InputStream): String {
        ZipInputStream(input).use { zip ->
            while (true) {
                val entry = zip.nextEntry ?: break
                // Images and other parts are skipped, so only the text counts toward the memory limit.
                if (entry.name == "word/document.xml") return readWordXml(readLimited(zip, MAX_BYTES))
            }
        }
        throw IOException("This Word file has no document body.")
    }

    /**
     * Extracts Word paragraphs, line breaks, and tabs from the document XML.
     *
     * @param content XML bytes from the main Word document part.
     * @return The document's plain text.
     */
    private fun readWordXml(content: ByteArray): String {
        val parser = Xml.newPullParser().apply {
            setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, true)
            setInput(ByteArrayInputStream(content), null)
        }
        return buildString {
            while (true) {
                val event = parser.nextToken()
                if (event == XmlPullParser.END_DOCUMENT) break
                if (event == XmlPullParser.DOCDECL) throw IOException("Unexpected document type declaration.")
                if (parser.namespace != WORD) continue
                if (event == XmlPullParser.START_TAG) {
                    when (parser.name) {
                        "t" -> append(parser.nextText())
                        "tab" -> append('\t')
                        "br", "cr" -> append('\n')
                    }
                } else if (event == XmlPullParser.END_TAG && parser.name == "p") append('\n')
            }
        }.trimEnd()
    }
}
