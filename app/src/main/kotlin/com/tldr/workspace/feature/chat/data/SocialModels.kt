package com.tldr.workspace.feature.chat.data

import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import java.time.Instant
import java.util.Date
import java.util.Locale

private val handleFormat = Regex("[a-z0-9][a-z0-9_]{2,23}")
private const val INVITE_LIFETIME_MS = 6L * 24 * 60 * 60 * 1000

/**
 * Turns what a person typed into the exact username registry key, so older three-letter names can still be found.
 * Unlike signing up, looking someone up never applies the newer four-letter or reserved-name rules.
 * @param input Text typed by the person, with or without a leading @.
 * @return Lowercase username, or null when it cannot be a registered name.
 */
internal fun lookupUsername(input: String): String? =
    input.trim().removePrefix("@").lowercase(Locale.ROOT).takeIf { handleFormat.matches(it) }

/**
 * Splits a pasted list of usernames on spaces, commas and semicolons.
 * @param input Text such as "ana, ben_2 @cara".
 * @return Distinct valid usernames in the order typed.
 */
internal fun lookupUsernames(input: String): List<String> =
    input.split(Regex("[\\s,;]+")).filter { it.isNotBlank() }.mapNotNull(::lookupUsername).distinct()

/** Chat space ID for a global direct message, matching the website. */
internal fun globalDirectSpaceId(fromUid: String, pairId: String): String = "${fromUid}_dm-$pairId"

/** Chat space ID for a standalone group, matching the website. */
internal fun groupSpaceId(ownerUid: String, token: String): String = "${ownerUid}_group-$token"

/**
 * Builds the protected invitation record field for field as the website writes it.
 * @param now Current time; the invitation lasts six days from it.
 * @return Firestore fields accepted by the conversation request rules.
 */
internal fun conversationRequestFields(
    fromUid: String, toUid: String, fromUsername: String, toUsername: String,
    kind: String, spaceId: String, title: String, pairId: String, now: Date = Date(),
): Map<String, Any?> = mapOf(
    "fromUid" to fromUid, "toUid" to toUid, "fromUsername" to fromUsername, "toUsername" to toUsername,
    "kind" to kind, "spaceId" to spaceId, "title" to title, "pairId" to pairId,
    "createdAt" to FieldValue.serverTimestamp(), "expiresAt" to Timestamp(Date(now.time + INVITE_LIFETIME_MS)),
    "status" to "pending", "respondedAt" to null,
)

/** A person found by exact username. [connectedSpace] is set when a direct message already exists. */
internal data class SocialPeer(val uid: String, val username: String, val pairId: String, val connectedSpace: String)

/** One pending invitation to a direct message or group. */
internal data class ConversationInvite(
    val id: String, val fromUid: String, val toUid: String, val fromUsername: String, val toUsername: String,
    val kind: String, val spaceId: String, val title: String, val pairId: String, val expiresAt: Instant?,
)

/** Pending invitations sent to and by the signed-in account. */
internal data class InviteBox(val incoming: List<ConversationInvite>, val outgoing: List<ConversationInvite>) {
    companion object { val Empty = InviteBox(emptyList(), emptyList()) }
}

/** What happened when a direct message invitation was requested. */
internal data class InviteOutcome(val message: String, val spaceId: String? = null, val pairId: String? = null)

/**
 * Reads one invitation, ignoring records that are expired or not pending.
 * @param now Time used to drop expired invitations.
 */
internal fun DocumentSnapshot.toInvite(now: Instant = Instant.now()): ConversationInvite? {
    if (getString("status") != "pending") return null
    val expires = getTimestamp("expiresAt")?.toDate()?.toInstant()
    if (expires != null && !expires.isAfter(now)) return null
    return ConversationInvite(
        id, getString("fromUid") ?: return null, getString("toUid") ?: return null,
        getString("fromUsername") ?: return null, getString("toUsername") ?: return null,
        getString("kind") ?: return null, getString("spaceId") ?: return null, getString("title").orEmpty(),
        getString("pairId").orEmpty(), expires,
    )
}
