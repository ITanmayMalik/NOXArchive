package com.tldr.workspace.feature.account.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.tldr.workspace.core.design.SelectableRow
import com.tldr.workspace.core.preferences.ThemeMode
import com.tldr.workspace.feature.account.data.USERNAME_FORMAT_HINT
import com.tldr.workspace.feature.account.data.normalizeUsername
import kotlin.math.roundToInt

/** Features shown one at a time while a new account is set up, so people discover what the app can do. */
private val onboardingTips = listOf(
    "Boards that move" to "Drag work across your Kanban board, or plan a sprint from the backlog.",
    "An encrypted vault" to "Keep API keys and secrets in a project vault that opens with your biometrics.",
    "Docs and sheets" to "Write documents and build spreadsheets right next to your tasks.",
    "Chat with context" to "Mention teammates and link project documents straight from a message.",
    "Take your work with you" to "Export a project any time. Your work is never locked in.",
)

private const val ONBOARDING_STEPS = 3

/**
 * Shows how far through setup the person is, as a bar plus a percentage and step count.
 * @param page Zero-based current step.
 */
@Composable
internal fun OnboardingProgress(page: Int) {
    val fraction = (page + 1) / ONBOARDING_STEPS.toFloat()
    val percent = (fraction * 100).roundToInt()
    Column(Modifier.semantics(mergeDescendants = true) { contentDescription = "Step ${page + 1} of $ONBOARDING_STEPS, $percent percent done" },
        verticalArrangement = Arrangement.spacedBy(6.dp)) {
        LinearProgressIndicator(progress = { fraction }, Modifier.fillMaxWidth())
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("$percent% done", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
            Text("Step ${page + 1} of $ONBOARDING_STEPS", style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** A "did you know" card that points at one feature. */
@Composable
private fun OnboardingTip(title: String, body: String) {
    Surface(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.surfaceContainerLow) {
        Column(Modifier.padding(16.dp).semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Did you know?", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(title, style = MaterialTheme.typography.titleMedium)
            Text(body, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/**
 * Walks a new account through three short steps: pick a username, pick an appearance, then finish.
 * The username is only reserved on the last step, so going back never loses a choice.
 * @param step Account awaiting a username and any suggestion.
 * @param enabled Whether the form can be used right now.
 * @param notice Feedback from the latest reservation attempt.
 * @param theme Appearance currently saved.
 * @param setTheme Saves a new appearance immediately so the person sees it.
 * @param submit Receives the username to reserve once setup is finished.
 * @param signOut Leaves setup and returns to sign-in.
 */
@Composable
internal fun OnboardingWizard(
    step: AuthStep.ChooseUsername, enabled: Boolean, notice: AuthNotice?, theme: ThemeMode, setTheme: (ThemeMode) -> Unit,
    submit: (String) -> Unit, signOut: () -> Unit,
) = key(step.account.uid) {
    val username = rememberTextFieldState(step.suggestion)
    val focus = LocalFocusManager.current
    var page by rememberSaveable { mutableIntStateOf(0) }
    var problem by remember { mutableStateOf<String?>(null) }
    val tips = remember { onboardingTips.shuffled() }
    // A rejected username (for example one already taken) sends the person back to fix it.
    LaunchedEffect(notice) { if (notice?.error == true && page != 0) page = 0 }
    BackHandler(page > 0 && enabled) { page -= 1 }
    val next = {
        focus.clearFocus()
        if (page == 0 && normalizeUsername(username.text.toString()) == null) problem = USERNAME_FORMAT_HINT
        else if (page < ONBOARDING_STEPS - 1) { problem = null; page += 1 }
        else submit(username.text.toString())
    }
    OnboardingProgress(page)
    when (page) {
        0 -> {
            Text("Pick your username", style = MaterialTheme.typography.titleLarge)
            Text("This is how teammates find and mention you. It is permanent.", style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
            UsernameField(username, enabled) { next() }
            problem?.let { Text(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium) }
            AuthFeedback(notice)
        }
        1 -> {
            Text("Choose how it looks", style = MaterialTheme.typography.titleLarge)
            Text("You can change this later in Settings.", style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
            ThemeMode.entries.forEach { mode -> SelectableRow(mode.label, theme == mode) { setTheme(mode) } }
            OnboardingTip(tips[0].first, tips[0].second)
        }
        else -> {
            Text("Here is what you can do", style = MaterialTheme.typography.titleLarge)
            Text("A few things worth trying first.", style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
            tips.take(3).forEach { OnboardingTip(it.first, it.second) }
            AuthFeedback(notice)
        }
    }
    AuthPrimaryAction(if (page == ONBOARDING_STEPS - 1) "Finish setup" else "Next", enabled, next)
    if (page > 0) OutlinedButton({ page -= 1 }, Modifier.fillMaxWidth().heightIn(min = 48.dp), enabled = enabled,
        shape = MaterialTheme.shapes.medium) { Text("Back") }
    else AuthBackAction(enabled, signOut)
}
