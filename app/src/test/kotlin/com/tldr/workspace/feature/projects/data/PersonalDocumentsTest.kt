package com.tldr.workspace.feature.projects.data

import com.tldr.workspace.core.workspace.Transaction
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

/** Verifies that shared personal-document storage never becomes a quota-bearing project. */
class PersonalDocumentsTest {
    /** Creates storage once and preserves existing content on repeated entry. */
    @Test fun personalStorageIsIdempotentAndExcludedFromProjectCounts() {
        val records = JSONArray().put(JSONObject().put("id", "project"))
        val transaction = Transaction(records)
        val id = transaction.ensurePersonalDocuments()
        transaction.project(id).getJSONArray("notes").put(JSONObject().put("id", "note"))
        assertEquals(id, transaction.ensurePersonalDocuments())
        assertEquals(2, records.length())
        assertEquals(1, records.userProjectCount())
        assertEquals(1, transaction.project(id).getJSONArray("notes").length())
        assertEquals("personal-documents", transaction.project(id).getString("kind"))
    }
}
