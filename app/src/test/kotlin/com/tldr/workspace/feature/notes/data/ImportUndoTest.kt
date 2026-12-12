package com.tldr.workspace.feature.notes.data

import com.tldr.workspace.core.workspace.Transaction
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

/** Verifies atomic, record-scoped import reversal. */
class ImportUndoTest {
    /** Preserves unrelated records and ignores JSON object key order. */
    @Test fun undoRemovesOnlyTheImportedBatch() {
        val project = JSONObject("""{"id":"p","notes":[{"id":"old"},{"id":"new","body":"Imported"}],"tasks":[{"id":"t","points":3},{"id":"other"}]}""")
        val transaction = Transaction(JSONArray().put(project))
        val batch = transaction.importUndo("p", setOf("old"), setOf("t"))
        project.getJSONArray("notes").put(1, JSONObject("""{"body":"Imported","id":"new"}"""))
        transaction.undoImport(batch)
        assertEquals("old", project.getJSONArray("notes").getJSONObject(0).getString("id"))
        assertEquals(1, project.getJSONArray("notes").length())
        assertEquals("other", project.getJSONArray("tasks").getJSONObject(0).getString("id"))
    }

    /** Rejects the whole reversal before removal when an imported record was edited. */
    @Test fun editedImportedRecordBlocksTheEntireUndo() {
        val project = JSONObject("""{"id":"p","notes":[{"id":"n","body":"Imported"}],"tasks":[{"id":"t"}]}""")
        val transaction = Transaction(JSONArray().put(project))
        val batch = transaction.importUndo("p", emptySet(), setOf("t"))
        project.getJSONArray("notes").getJSONObject(0).put("body", "Edited")
        assertThrows(IllegalArgumentException::class.java) { transaction.undoImport(batch) }
        assertEquals(1, project.getJSONArray("notes").length())
        assertEquals(1, project.getJSONArray("tasks").length())
    }
}
