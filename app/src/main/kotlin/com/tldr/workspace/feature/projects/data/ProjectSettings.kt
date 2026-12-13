package com.tldr.workspace.feature.projects.data

import com.tldr.workspace.core.workspace.Transaction
import com.tldr.workspace.core.workspace.objects
import com.tldr.workspace.core.workspace.value
import com.tldr.workspace.feature.work.data.web
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

/*
 * Project identity and team, stored where the website keeps them: the description on the record,
 * and icon, color, members and pending invitations in the record's `web` object.
 */

internal val PROJECT_COLOR_NAMES =
    listOf("violet", "indigo", "blue", "cyan", "teal", "green", "amber", "peach", "red", "rose", "brown", "gray")

internal data class PendingInvite(val id: String, val email: String)

/** How a project looks and who is on it. */
internal data class ProjectProfile(
    val description: String = "", val icon: String = "folder", val color: String = "violet",
    val members: List<String> = emptyList(), val invites: List<PendingInvite> = emptyList(),
)

internal fun JSONObject.readProfile(): ProjectProfile {
    val web = optJSONObject("web")
    val members = web?.optJSONArray("members")
    return ProjectProfile(
        value("description").ifBlank { web.value("description") },
        web.value("icon").ifBlank { "folder" }, web.value("color").ifBlank { "violet" },
        (0 until (members?.length() ?: 0)).map { members!!.optString(it) }.filter(String::isNotBlank),
        web?.optJSONArray("pendingInvites")?.objects().orEmpty().filter { it.value("status") == "pending" }
            .map { PendingInvite(it.value("id"), it.value("email")) },
    )
}

/** Saves a project's name, description, icon and color. */
internal fun Transaction.saveProjectIdentity(projectId: String, name: String, description: String, icon: String, color: String) {
    val title = name.trim()
    val about = description.trim()
    require(title.length in 1..80) { "Enter a project name of 1 to 80 characters." }
    require(about.length <= 240) { "Keep the description within 240 characters." }
    val project = project(projectId)
    project.put("name", title).put("description", about)
    project.web().put("name", title).put("description", about)
        .put("icon", projectIconFor(icon).id)
        .put("color", color.takeIf { it in PROJECT_COLOR_NAMES } ?: PROJECT_COLOR_NAMES.first())
}

private val emailAddress = Regex("^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\\.[a-z0-9-]+)+$")

/** @return Unique addresses from a comma, semicolon or space separated list. */
internal fun inviteEmails(input: String): List<String> =
    input.split(Regex("[\\s,;]+")).filter(String::isNotEmpty).map(String::lowercase).distinct().onEach {
        require(it.length <= 254 && emailAddress.matches(it)) { "Check this email address: $it" }
    }

/**
 * Records pending invitations. The plan decides whether inviting is allowed and how many people fit.
 * @param most Most people the plan allows on a project, including the owner and pending invitations.
 */
internal fun Transaction.addPendingInvites(projectId: String, input: String, most: Int?) {
    val web = project(projectId).web()
    val invites = web.optJSONArray("pendingInvites") ?: JSONArray().also { web.put("pendingInvites", it) }
    val taken = invites.objects().filter { it.value("status") == "pending" }.map { it.value("email").lowercase() }.toSet()
    val fresh = inviteEmails(input).filterNot { it in taken }
    require(fresh.isNotEmpty()) { "Enter an email address to invite." }
    val members = web.optJSONArray("members")?.length() ?: 0
    require(most == null || maxOf(members, 1) + taken.size + fresh.size <= most) {
        "Your plan allows $most people per project, including the owner and pending invitations."
    }
    val now = System.currentTimeMillis()
    fresh.forEach {
        invites.put(JSONObject().put("id", UUID.randomUUID().toString()).put("email", it).put("status", "pending").put("createdAt", now))
    }
}

internal fun Transaction.cancelPendingInvite(projectId: String, inviteId: String) {
    val invites = project(projectId).web().optJSONArray("pendingInvites") ?: return
    (0 until invites.length()).firstOrNull { invites.optJSONObject(it).value("id") == inviteId }?.let(invites::remove)
}

internal fun Transaction.removeProjectMember(projectId: String, name: String) {
    val web = project(projectId).web()
    val members = web.optJSONArray("members") ?: return
    web.put("members", JSONArray((0 until members.length()).map { members.optString(it) }.filterNot { it == name }))
}
