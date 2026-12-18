package com.tldr.workspace.feature.account.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UsernameTest {
    /** Normalizes alternate capitalizations and surrounding spaces to the same username. */
    @Test
    fun normalizesToOneSpelling() {
        assertEquals("team_42", normalizeUsername("  TEAM_42 "))
        assertEquals("team_42", normalizeUsername("team_42"))
        assertEquals("1234", normalizeUsername("1234"))
    }

    /** Uses the same length and ASCII requirements as the Firestore registry. */
    @Test
    fun rejectsInvalidUsernames() {
        listOf("", "ab", "abc", "_team", "has spaces", "two-parts", "Jalapeño", "a/b", "a".repeat(25)).forEach {
            assertNull(it, normalizeUsername(it))
        }
        assertEquals("z".repeat(24), normalizeUsername("Z".repeat(24)))
    }

    /** Refuses reserved, look-alike and abusive names. */
    @Test
    fun rejectsReservedAndAbusiveNames() {
        listOf("admin", "Admin", "4dmin", "noxarchive", "support", "xxfuckxx").forEach {
            assertNull(it, normalizeUsername(it))
        }
        assertEquals("tanmay_malik", normalizeUsername("Tanmay_Malik"))
    }
}
