package com.tldr.workspace.feature.account.data

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.Source
import com.tldr.workspace.core.sync.ContextFirestore
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.IOException
import java.util.Locale
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.tasks.await

private val Context.usernamePreferences by preferencesDataStore(name = "usernames")
private val usernameFormat = Regex("[A-Za-z0-9][A-Za-z0-9_]{3,23}")
internal const val USERNAME_FORMAT_HINT = "Use 4–24 letters, numbers, or underscores, starting with a letter or number. Capitals are saved as lowercase. Reserved or offensive names are not allowed."

/** Names that look official or could impersonate NOX Archive or its staff. */
private val reservedNames = setOf(
    "admin", "administrator", "root", "support", "staff", "moderator", "mod", "system", "official", "security", "help", "owner",
    "nox", "noxarchive", "noxteam", "team", "billing", "abuse", "postmaster", "webmaster", "hostmaster", "api", "www", "mail",
    "email", "null", "undefined", "everyone", "here", "channel", "anonymous", "guest", "you", "me", "test", "demo",
)

/** Slurs and abusive words that must never appear inside a name. */
private val blockedWords = listOf(
    "nigger", "nigga", "faggot", "fuck", "shit", "cunt", "bitch", "whore", "rapist", "nazi", "hitler", "kkk", "pedo", "isis",
    "asshole", "dickhead", "retard",
)

/** Lowercases and folds look-alike digits so 4dmin and admin are treated alike. */
private fun squash(value: String): String = value.lowercase(Locale.ROOT).filter { it.isLetterOrDigit() }
    .replace('0', 'o').replace('1', 'i').replace('3', 'e').replace('4', 'a').replace('5', 's')

/** Whether a name is reserved or abusive, ignoring case and look-alike digits. */
internal fun isBlockedName(value: String): Boolean {
    val flat = squash(value)
    return flat in reservedNames || blockedWords.any { it in flat }
}

/**
 * Validates a username and converts it to the spelling used throughout NOX Archive.
 * @param input Username entered by the user.
 * @return Trimmed lowercase username, or null when the input is invalid.
 */
internal fun normalizeUsername(input: String): String? =
    input.trim().takeIf { usernameFormat.matches(it) && !isBlockedName(it) }?.lowercase(Locale.ROOT)

internal class UsernameTakenException : IllegalStateException("This username is already reserved.")

/** Reserves one permanent username per account and caches confirmed usernames for offline startup. */
@Singleton
internal class FirebaseUsernameRepository @Inject constructor(@ApplicationContext context: Context) : UsernameRepository {
    private val preferences = context.usernamePreferences
    private val saved = preferences.data.catch { error ->
        if (error is IOException) emit(emptyPreferences()) else throw error
    }
    private val database get() = ContextFirestore.database

    /**
     * Retains the signup choice until the account completes verification.
     * @param uid Firebase account ID.
     * @param username Validated username requested during signup.
     */
    override suspend fun rememberRequest(uid: String, username: String) {
        savePreference { it[stringPreferencesKey("requested_$uid")] = username }
    }

    /**
     * Reads a choice entered before email verification.
     * @param uid Firebase account ID.
     * @return Pending username if one was entered on this device.
     */
    override suspend fun requested(uid: String): String? = saved.first()[stringPreferencesKey("requested_$uid")]

    /**
     * Checks the account's existing identity against the server when needed.
     * @param uid Firebase account ID.
     * @return Confirmed username, or null when the server confirms the account has none.
     */
    override suspend fun find(uid: String): String? {
        saved.first()[stringPreferencesKey("confirmed_$uid")]?.let { return it }
        return identity(uid).get(Source.SERVER).await().getString("username")?.also { confirm(uid, it) }
    }

    /**
     * Creates the global reservation and account identity in a single transaction.
     * @param uid Firebase account ID.
     * @param username Validated requested username.
     * @return The username tied to the account, including any earlier successful assignment.
     */
    override suspend fun claim(uid: String, username: String): String {
        require(normalizeUsername(username) == username)
        val identity = identity(uid)
        val reservation = database.collection("contextUsernames").document(username)
        val confirmed = database.runTransaction { transaction ->
            transaction.get(identity).getString("username")?.let { return@runTransaction it }
            if (transaction.get(reservation).exists()) return@runTransaction null
            transaction.set(identity, mapOf("username" to username, "claimedAt" to FieldValue.serverTimestamp()))
            transaction.set(reservation, mapOf("ownerUid" to uid, "claimedAt" to FieldValue.serverTimestamp()))
            username
        }.await() ?: throw UsernameTakenException()
        confirm(uid, confirmed)
        return confirmed
    }

    /**
     * Resolves the document containing the account's permanent username.
     * @param uid Firebase account ID.
     * @return Reference to the identity document.
     */
    private fun identity(uid: String) = database.collection("contextAccounts").document(uid)
        .collection("identity").document("username")

    /**
     * Stores a server-confirmed username and drops the pending signup choice.
     * @param uid Firebase account ID.
     * @param username Permanently assigned username.
     */
    private suspend fun confirm(uid: String, username: String) {
        savePreference {
            it[stringPreferencesKey("confirmed_$uid")] = username
            it.remove(stringPreferencesKey("requested_$uid"))
        }
    }

    /**
     * Updates the local cache when its storage is available.
     * @param update Changes to apply to the cached preferences.
     */
    private suspend fun savePreference(update: (MutablePreferences) -> Unit) {
        try {
            preferences.edit { update(it) }
        } catch (_: IOException) {
            // The confirmed Firestore identity can be recovered on the next connected startup.
        }
    }
}

/** Backend contract for unique usernames. */
internal interface UsernameRepository {
    suspend fun rememberRequest(uid: String, username: String)
    suspend fun requested(uid: String): String?
    suspend fun find(uid: String): String?
    suspend fun claim(uid: String, username: String): String
}
