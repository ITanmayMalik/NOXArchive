package com.tldr.workspace.core.design

import androidx.compose.foundation.border
import androidx.compose.ui.draw.shadow
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/**
 * Displays NOX Archive's rounded, accessible feedback banners with optional Undo and Dismiss actions.
 * @param state Queue of messages to display.
 * @param modifier Layout and inset handling supplied by the host screen.
 */
@Composable
internal fun WorkspaceFeedbackHost(state: SnackbarHostState, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    SnackbarHost(state, modifier.widthIn(max = 560.dp).padding(horizontal = 12.dp, vertical = 8.dp)) { data ->
        Snackbar(
            snackbarData = data,
            shape = MaterialTheme.shapes.large,
            modifier = Modifier.shadow(6.dp, MaterialTheme.shapes.large).border(1.dp, colors.outlineVariant, MaterialTheme.shapes.large),
            containerColor = colors.surfaceContainerHigh,
            contentColor = colors.onSurface,
            actionColor = colors.primary,
            dismissActionContentColor = colors.onSurfaceVariant,
        )
    }
}

/**
 * Presents reversible feedback for three seconds, with the caller's accessibility-adjusted timeout.
 * @param message Specific completed operation.
 * @param timeoutMillis Recommended visible lifetime, including assistive-technology adjustments.
 * @return Action result, or Dismissed when the opportunity expires.
 */
internal suspend fun SnackbarHostState.showUndoFeedback(message: String, timeoutMillis: Long): androidx.compose.material3.SnackbarResult =
    kotlinx.coroutines.withTimeoutOrNull(timeoutMillis) {
        showSnackbar(message, actionLabel = "Undo", withDismissAction = true, duration = androidx.compose.material3.SnackbarDuration.Indefinite)
    } ?: androidx.compose.material3.SnackbarResult.Dismissed
