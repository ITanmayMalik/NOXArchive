package com.tldr.workspace.feature.calendar.ui

import android.content.ContentResolver
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.auth.FirebaseAuth
import com.tldr.workspace.feature.account.data.AccountPlanRepository
import com.tldr.workspace.feature.calendar.data.*
import com.tldr.workspace.feature.projects.data.Project
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

internal data class CalendarTransferState(val busy: Boolean = false, val review: CalendarFile? = null, val notice: String = "", val link: String = "")

/** Owns lifecycle-safe file I/O, account limits and explicit calendar publication. */
internal class CalendarTransferModel(private val resolver: ContentResolver, private val subscriptions: CalendarSubscription, private val plans: AccountPlanRepository) : ViewModel() {
    private val mutable = MutableStateFlow(CalendarTransferState())
    val state = mutable.asStateFlow()
    /** Reads and validates an explicitly selected file under the account's limit. @param uri Document URI. */
    fun select(uri: Uri) = perform {
        val tier = try { plans.plan() } catch (error: Exception) { if (error is CancellationException) throw error; "free" }
        val limit = when (tier) { "premium" -> 4_000_000; "business", "solo" -> 8_000_000; else -> 1_000_000 }
        val file = readCalendar(resolver, uri, limit)
        mutable.update { it.copy(review = file) }
    }
    /** Writes a selected project snapshot to an explicit document destination. @param uri Export destination. @param project Calendar snapshot. */
    fun export(uri: Uri, project: Project) = perform {
        val content = withContext(Dispatchers.Default) { exportCalendar(project) }
        writeCalendar(resolver, uri, content)
        mutable.update { it.copy(notice = "Calendar exported. Use Calendar sync for ongoing updates.") }
    }
    /** Clears a reviewed file after cancellation or a successful atomic import. @param notice Optional result. */
    fun closeReview(notice: String = "") { mutable.update { it.copy(review = null, notice = notice) } }
    /** Publishes or revokes after explicit device-local origin approval. @param project Calendar snapshot. @param origin User-approved website. @param revoke Invalidates the private link. @param saved Persists endpoint settings after server acknowledgement. */
    fun publish(project: Project, origin: String, revoke: Boolean, saved: (String) -> Unit) = perform {
        val base = calendarOrigin(origin); val uid = requireNotNull(FirebaseAuth.getInstance().currentUser?.uid) { "Sign in to enable subscriptions." }
        subscriptions.approve(uid, base)
        val link = subscriptions.publish(project, base, revoke, uid)
        mutable.update { it.copy(link = link, notice = if (revoke) "Link revoked. Existing downloaded copies remain in the other app." else "Private link ready. Paste it into your calendar app. Updates publish while NOX is open and online.") }
        saved(if (revoke) "" else base)
    }
    /** Serializes async operations and reports safe failures without swallowing cancellation. @param operation Account or file operation. */
    private fun perform(operation: suspend () -> Unit) {
        if (mutable.value.busy) return
        mutable.update { it.copy(busy = true, notice = "") }
        viewModelScope.launch {
            try { operation() }
            catch (error: Exception) { if (error is CancellationException) throw error; mutable.update { it.copy(notice = if (error is IllegalArgumentException) error.message.orEmpty() else "Calendar operation could not finish. Check your connection or file permissions and try again.") } }
            finally { mutable.update { it.copy(busy = false) } }
        }
    }
}
