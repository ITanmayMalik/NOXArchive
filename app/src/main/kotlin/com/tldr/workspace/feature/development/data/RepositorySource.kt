package com.tldr.workspace.feature.development.data

import com.tldr.workspace.feature.projects.data.Project
import javax.inject.Inject

/*
 * The shape the website's GitHub service returns, and the contract a backend implements to provide it.
 */

internal data class PullRequest(
    val number: Int, val title: String, val state: String, val draft: Boolean, val author: String,
    val head: String, val base: String, val checks: String,
)

internal data class RepositoryIssue(val number: Int, val title: String, val state: String, val author: String)
internal data class Branch(val name: String, val isDefault: Boolean, val ahead: Int, val author: String)
internal data class Commit(val sha: String, val message: String, val author: String, val branch: String, val date: Long)

internal data class Repository(
    val owner: String, val name: String, val private: Boolean, val sample: Boolean,
    val pulls: List<PullRequest>, val issues: List<RepositoryIssue>, val branches: List<Branch>, val commits: List<Commit>,
)

internal sealed interface RepositoryResult {
    data class Ready(val repository: Repository) : RepositoryResult
    data object NotLinked : RepositoryResult
    data object Unavailable : RepositoryResult
    data class Failed(val message: String) : RepositoryResult
}

/** Loads the repository linked to a project. */
internal interface RepositorySource {
    suspend fun load(project: Project): RepositoryResult
}

/** Used until a backend provides GitHub: the demo project shows a sample and others say it isn't available. */
internal class UnconnectedRepositorySource @Inject constructor() : RepositorySource {
    override suspend fun load(project: Project): RepositoryResult =
        if (project.demo) RepositoryResult.Ready(sampleRepository()) else RepositoryResult.Unavailable
}

private fun sampleRepository(): Repository {
    val now = System.currentTimeMillis()
    val day = 86_400_000L
    val commits = listOf(
        Commit("9f3a1c2", "Polish onboarding checklist", "Maya Chen", "main", now - day / 6),
        Commit("41bd7e0", "Fix invite flow redirect", "Alex Morgan", "fix/invite-bug", now - day),
        Commit("c08e2aa", "Add billing page summary", "Sam Rivera", "feature/billing", now - 2 * day),
        Commit("7712f9d", "Update search index job", "Priya Patel", "feature/search", now - 3 * day),
        Commit("a53c440", "Initial project setup", "Maya Chen", "main", now - 30 * day),
    )
    return Repository(
        "nox-demo", "website-relaunch", private = false, sample = true,
        pulls = listOf(
            PullRequest(23, "Add billing page summary", "open", false, "sam", "feature/billing", "main", "passing"),
            PullRequest(22, "Fix invite flow redirect", "open", true, "alex", "fix/invite-bug", "main", "pending"),
            PullRequest(21, "Document the sync engine", "merged", false, "noor", "docs/api", "main", "passing"),
        ),
        issues = listOf(
            RepositoryIssue(101, "Slow while loading the task board", "open", "priya"),
            RepositoryIssue(100, "Wrong colour in dark theme", "closed", "jordan"),
        ),
        branches = listOf(
            Branch("main", true, 0, "Maya Chen"), Branch("feature/billing", false, 4, "Sam Rivera"),
            Branch("feature/search", false, 2, "Priya Patel"), Branch("fix/invite-bug", false, 1, "Alex Morgan"),
        ),
        commits = commits,
    )
}
