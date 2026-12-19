package com.tldr.workspace.feature.chat.data

import com.google.firebase.Timestamp
import java.util.Date
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SocialModelsTest {
    /** Finds people by exact handle, including short legacy names that sign-up no longer allows. */
    @Test
    fun lookupKeepsLegacyThreeLetterNames() {
        assertEquals("ana", lookupUsername("  @Ana "))
        assertEquals("team_42", lookupUsername("TEAM_42"))
        assertEquals("admin", lookupUsername("admin"))
        listOf("", "@", "ab", "has space", "_x_", "a".repeat(25)).forEach { assertNull(it, lookupUsername(it)) }
    }

    /** Splits a pasted list and drops duplicates and invalid entries. */
    @Test
    fun listsSplitOnSpacesCommasAndSemicolons() {
        assertEquals(listOf("ana", "ben_2", "cara"), lookupUsernames("ana, Ben_2;@cara ana ??"))
    }

    /** Uses the same IDs as the website so both apps open the same conversation. */
    @Test
    fun idsMatchTheWebsite() {
        assertEquals("u1~u2", directChatId("u2", "u1"))
        assertEquals("u1_dm-u1~u2", globalDirectSpaceId("u1", "u1~u2"))
        assertEquals("u1_group-abc", groupSpaceId("u1", "abc"))
    }

    /** Writes exactly the keys the Firestore rules allow, with a six day expiry. */
    @Test
    fun requestHasOnlyAllowedKeys() {
        val now = Date(1_000_000_000_000L)
        val fields = conversationRequestFields("u1", "u2", "ana", "ben", "direct", "u1_dm-u1~u2", "Direct message", "u1~u2", now)
        assertEquals(
            setOf("fromUid", "toUid", "fromUsername", "toUsername", "kind", "spaceId", "title", "pairId", "createdAt", "expiresAt", "status", "respondedAt"),
            fields.keys,
        )
        assertEquals("pending", fields["status"])
        assertNull(fields["respondedAt"])
        assertEquals(Timestamp(Date(now.time + 6L * 86_400_000L)), fields["expiresAt"])
    }
}
