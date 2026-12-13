package com.tldr.workspace.feature.calendar.data

import android.content.Context
import androidx.core.content.edit
import com.google.firebase.auth.FirebaseAuth
import com.tldr.workspace.feature.projects.data.Project
import org.json.JSONObject
import org.json.JSONArray
import java.net.URI
import java.net.HttpURLConnection
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

/** Normalizes an explicitly approved HTTPS website origin. @param value User-entered website. @return Origin without paths or credentials. */
internal fun calendarOrigin(value: String): String {
    val uri = URI(value.trim())
    require(uri.scheme == "https" && !uri.host.isNullOrBlank() && uri.userInfo == null && uri.query == null && uri.fragment == null && (uri.path.isNullOrEmpty() || uri.path == "/")) { "Enter your trusted NOX Archive HTTPS website address, without a path." }
    return "https://${uri.host}${if (uri.port == -1) "" else ":${uri.port}"}"
}

/** Builds a calendar-only publication, excluding notes and secrets. @param project Current project. @return Minimal server payload. */
internal fun calendarPayload(project: Project): JSONObject = JSONObject().put("projectId", project.id).put("name", project.title)
    .put("tasks", JSONArray(project.tasks.map { task -> JSONObject().put("id", task.id).put("title", task.title).put("description", task.description).put("due", task.details.due?.toString()).put("status", task.status.storedValue) }))
    .put("sprints", JSONArray(project.sprints.map { sprint -> JSONObject().put("id", sprint.id).put("title", sprint.title).put("start", sprint.chart.start.toString()).put("end", sprint.chart.end.toString()) }))

/** Uses device-local origin consent so synced or imported metadata cannot redirect Firebase credentials. @param context Private preferences context. */
internal class FirebaseCalendarSubscription @javax.inject.Inject constructor(@dagger.hilt.android.qualifiers.ApplicationContext private val context: Context) : CalendarSubscription {
    private val prefs get() = context.getSharedPreferences("calendar-origins", Context.MODE_PRIVATE)
    /** Records explicit approval on this device. @param uid Current account. @param origin Trusted website address. */
    override fun approve(uid: String, origin: String) { prefs.edit { putBoolean("$uid:${calendarOrigin(origin)}", true) } }
    /** Checks device-specific consent before sending account credentials. @param uid Current account. @param origin Website address. @return Whether this device approved it. */
    override fun approved(uid: String, origin: String): Boolean = runCatching { prefs.getBoolean("$uid:${calendarOrigin(origin)}", false) }.getOrDefault(false)
    /** Publishes or revokes this account's private subscription. @param project Current calendar. @param origin Approved HTTPS website. @param revoke Whether to invalidate its link. @param expectedUid Bound account to protect against account switching. @return Private subscription URL, empty after revocation. */
    override suspend fun publish(project: Project, origin: String, revoke: Boolean, expectedUid: String?): String {
        val base = calendarOrigin(origin); val user = requireNotNull(FirebaseAuth.getInstance().currentUser) { "Sign in to enable subscriptions." }
        require((expectedUid == null || user.uid == expectedUid) && user.isEmailVerified && approved(user.uid, base)) { "Approve your trusted NOX website on this device first." }
        val token = requireNotNull(user.getIdToken(false).await().token)
        val body = if (revoke) JSONObject().put("projectId", project.id).put("revoke", true) else calendarPayload(project)
        return withContext(Dispatchers.IO) {
            val connection = URI("$base/api/calendar/feed").toURL().openConnection() as HttpURLConnection
            try {
                connection.instanceFollowRedirects = false; connection.requestMethod = "POST"; connection.connectTimeout = 15_000; connection.readTimeout = 25_000
                connection.setRequestProperty("Content-Type", "application/json"); connection.setRequestProperty("Authorization", "Bearer $token"); connection.doOutput = true
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                require(connection.responseCode == 200) { "Could not update the subscription. Check your account and trusted website address." }
                val response = JSONObject(connection.inputStream.bufferedReader().use { it.readText().take(4096) })
                if (revoke) "" else {
                    val path = response.getString("path"); require(Regex("/api/calendar/subscribe/[a-f0-9]{64}\\.ics").matches(path)) { "Website returned an invalid subscription." }; base + path
                }
            } finally { connection.disconnect() }
        }
    }
}

/** Backend contract for publishing subscribable calendars. */
internal interface CalendarSubscription {
    fun approve(uid: String, origin: String)
    fun approved(uid: String, origin: String): Boolean
    suspend fun publish(project: Project, origin: String, revoke: Boolean = false, expectedUid: String? = null): String
}
