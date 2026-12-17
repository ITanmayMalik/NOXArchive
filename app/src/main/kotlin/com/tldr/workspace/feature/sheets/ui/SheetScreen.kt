package com.tldr.workspace.feature.sheets.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import android.content.ClipData
import android.content.ClipboardManager
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.tldr.workspace.app.WorkspaceModel
import com.tldr.workspace.core.design.ActionMenu
import com.tldr.workspace.core.design.MenuAction
import com.tldr.workspace.feature.sheets.data.*
import com.tldr.workspace.feature.work.ui.BoardMenu
import kotlinx.coroutines.launch
import com.tldr.workspace.feature.notes.data.Note

private val cellWidth = 104.dp
private val cellHeight = 40.dp
private val numberWidth = 48.dp

/** A spreadsheet grid with a formula bar. Tap a cell, type a value or a formula such as =SUM(A1:A5), then press Done. */
@Composable
internal fun SheetPage(projectId: String, note: Note, model: WorkspaceModel, saving: Boolean) {
    val book = note.sheet ?: return
    var picked by rememberSaveable(note.id) { mutableStateOf<String?>(null) }
    // A tab removed on another device falls back to the first one.
    val tab = picked?.takeIf { id -> book.others.any { it.id == id } }
    val sheet = tab?.let { id -> book.others.first { it.id == id }.sheet } ?: book
    val evaluator = remember(sheet) { Evaluator(sheet.rows) }
    val hidden = remember(sheet) { sheet.hiddenByView(evaluator) }
    val shownColumns = (0 until sheet.columnCount).filter { it !in sheet.hiddenColumns }
    var filtering by rememberSaveable { mutableStateOf(false) }
    var charting by rememberSaveable { mutableStateOf(false) }
    var row by rememberSaveable(note.id, tab) { mutableIntStateOf(0) }
    var column by rememberSaveable(note.id, tab) { mutableIntStateOf(0) }
    var input by remember(note.id, tab, row, column, sheet.raw(row, column)) { mutableStateOf(sheet.raw(row, column)) }
    var renaming by rememberSaveable { mutableStateOf(false) }
    val scroll = rememberScrollState()
    val commit = {
        val r = row
        val c = column
        val text = input
        if (!saving && !book.live && text != sheet.raw(r, c)) model.save({ setCell(projectId, note.id, r, c, text, tab) })
    }
    val select = { r: Int, c: Int ->
        commit()
        row = r
        column = c
    }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val edit = { change: (Sheet) -> Sheet -> if (!saving) model.save({ editSheet(projectId, note.id, tab, change) }) }
    val style = { change: (CellFormat) -> CellFormat ->
        val r = row
        val c = column
        edit { it.restyle(r, c, change) }
    }
    val renderRow: @Composable (Int) -> Unit = { r ->
        Row {
            Heading("${r + 1}", Modifier.size(numberWidth, cellHeight), r == row)
            Row(Modifier.horizontalScroll(scroll)) {
                shownColumns.forEach { c ->
                    val value = evaluator.value(r, c)
                    val format = sheet.format(r, c)
                    val selected = r == row && c == column
                    Box(
                        Modifier.size(sheet.widths[c]?.dp ?: cellWidth, cellHeight)
                            .border(if (selected) 2.dp else 0.5.dp, if (selected) MaterialTheme.colorScheme.primary
                                else MaterialTheme.colorScheme.outlineVariant)
                            .clickable { select(r, c) }.padding(horizontal = 6.dp),
                        contentAlignment = Alignment.CenterStart,
                    ) {
                        Text(displayValue(value, format?.number), Modifier.fillMaxWidth(), maxLines = 1,
                            overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium,
                            fontWeight = if (format?.bold == true) FontWeight.Bold else null,
                            fontStyle = if (format?.italic == true) FontStyle.Italic else null,
                            textAlign = when (format?.align) {
                                "l" -> TextAlign.Start
                                "c" -> TextAlign.Center
                                "r" -> TextAlign.End
                                else -> if (value is Double) TextAlign.End else TextAlign.Start
                            })
                    }
                }
            }
        }
    }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(note.title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, maxLines = 1,
                overflow = TextOverflow.Ellipsis)
            ActionMenu("Sheet actions", !saving && !book.live, listOf(
                MenuAction("Rename") { renaming = true },
                MenuAction("Insert row above") { val r = row; edit { it.insertRow(r) } },
                MenuAction("Insert row below") { val r = row; edit { it.insertRow(r + 1) } },
                MenuAction("Delete row") { val r = row; edit { it.deleteRow(r) } },
                MenuAction("Insert column left") { val c = column; edit { it.insertColumn(c) } },
                MenuAction("Insert column right") { val c = column; edit { it.insertColumn(c + 1) } },
                MenuAction("Delete column") { val c = column; edit { it.deleteColumn(c) } },
                MenuAction("Sort column A to Z") { val c = column; edit { it.sortByColumn(c, false) } },
                MenuAction("Sort column Z to A") { val c = column; edit { it.sortByColumn(c, true) } },
                MenuAction(if (sheet.frozen) "Unfreeze header row" else "Freeze header row") { edit { it.copy(frozen = !it.frozen) } },
                MenuAction("Filter this column") { commit(); filtering = true },
                MenuAction("Charts") { commit(); charting = true },
                MenuAction("Copy cell") {
                    context.getSystemService(ClipboardManager::class.java)
                        .setPrimaryClip(ClipData.newPlainText("Cell", sheet.raw(row, column)))
                },
                MenuAction("Paste") {
                    val text = context.getSystemService(ClipboardManager::class.java)
                        .primaryClip?.getItemAt(0)?.coerceToText(context)?.toString().orEmpty()
                    val r = row
                    val c = column
                    val block = parseDelimited(text.trimEnd('\r', '\n'), '\t')
                    if (block.isNotEmpty()) edit { it.paste(r, c, block) }
                },
                MenuAction("Export CSV") { scope.launch { shareSheetCsv(context, note.title, sheet) } },
            ))
        }
        if (book.live) Text("Shared for editing together. Edit it on noxarchive.ca.", Modifier.padding(horizontal = 16.dp),
            style = MaterialTheme.typography.bodySmall)
        OutlinedTextField(
            value = input, onValueChange = { input = it }, singleLine = true, readOnly = book.live,
            label = { Text("${columnName(column)}${row + 1}") },
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = {
                commit()
                if (row + 1 < sheet.rowCount) row++
            }),
        )
        FlowRow(Modifier.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            val current = sheet.format(row, column) ?: CellFormat()
            val saving = saving || book.live
            FilterChip(current.bold, { style { it.copy(bold = !it.bold) } }, { Text("Bold") }, enabled = !saving)
            FilterChip(current.italic, { style { it.copy(italic = !it.italic) } }, { Text("Italic") }, enabled = !saving)
            BoardMenu("Align", listOf("Automatic", "Left", "Center", "Right"), !saving) { pick ->
                style { it.copy(align = listOf(null, "l", "c", "r")[pick]) }
            }
            BoardMenu("Format", listOf("Automatic", "Number", "Currency", "Percent"), !saving) { pick ->
                style { it.copy(number = listOf(null, "num", "cur", "pct")[pick]) }
            }
        }
        Row {
            Box(Modifier.size(numberWidth, cellHeight))
            Row(Modifier.horizontalScroll(scroll)) {
                shownColumns.forEach { c ->
                    Heading(columnName(c), Modifier.size(sheet.widths[c]?.dp ?: cellWidth, cellHeight), c == column)
                }
            }
        }
        val pinned = if (sheet.frozen) sheet.frozenRows.coerceIn(1, 5) else 0
        val below = remember(sheet, hidden) { (pinned until sheet.rowCount).filter { it !in hidden } }
        (0 until pinned).filter { it !in hidden }.forEach { renderRow(it) }
        LazyColumn(Modifier.weight(1f).fillMaxWidth()) {
            items(below.size) { index -> renderRow(below[index]) }
        }
        SheetTabs(book, tab) { next -> commit(); picked = next }
    }
    if (filtering) {
        FilterDialog(sheet, evaluator, column, { next -> edit { it.copy(filter = next) } }) { filtering = false }
    }
    if (charting) {
        ChartsDialog(sheet, evaluator, column, saving, { next -> edit { it.copy(charts = next) } }) { charting = false }
    }
    if (renaming) {
        var name by remember { mutableStateOf(note.title) }
        AlertDialog(
            onDismissRequest = { renaming = false },
            title = { Text("Rename sheet") },
            text = { OutlinedTextField(name, { name = it }, singleLine = true) },
            confirmButton = {
                TextButton(enabled = !saving && name.isNotBlank(), onClick = {
                    model.save({ renameSheet(projectId, note.id, name) }) { renaming = false }
                }) { Text("Save") }
            },
            dismissButton = { TextButton({ renaming = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun Heading(text: String, modifier: Modifier, selected: Boolean) {
    Box(modifier.background(if (selected) MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.surfaceContainer)
        .border(0.5.dp, MaterialTheme.colorScheme.outlineVariant), contentAlignment = Alignment.Center) {
        Text(text, style = MaterialTheme.typography.labelMedium)
    }
}
