package com.tldr.workspace.feature.chat.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.tldr.workspace.feature.account.data.AccountPlanRepository
import kotlinx.coroutines.CancellationException

/**
 * Shows chat content only to Premium, Business and Unlimited accounts. An unverifiable plan stays locked.
 * @param uid Signed-in account.
 * @param back Leaves the locked screen, or null for a top-level tab.
 * @param content Chat screen for paid accounts.
 */
@Composable
internal fun PaidChatGate(uid: String, back: (() -> Unit)? = null, content: @Composable () -> Unit) {
    var attempt by remember(uid) { mutableIntStateOf(0) }
    var tier by remember(uid) { mutableStateOf<String?>(null) }
    var failed by remember(uid) { mutableStateOf(false) }
    LaunchedEffect(uid, attempt) {
        failed = false
        try {
            tier = com.tldr.workspace.core.backend.Backends.plans().plan(uid)
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            failed = true
        }
    }
    if (tier in listOf("premium", "business", "solo")) {
        content()
        return
    }
    Column(
        Modifier.fillMaxSize().padding(32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        when {
            failed -> {
                Text("Could not check your plan. Check your connection.", textAlign = TextAlign.Center)
                Button({ attempt++ }) { Text("Retry") }
            }
            tier == null -> CircularProgressIndicator()
            else -> {
                Text("Chats are locked", style = MaterialTheme.typography.headlineSmall)
                Text("Team chats and messages are for Premium and above.", textAlign = TextAlign.Center)
                TextButton({ attempt++ }) { Text("I have upgraded") }
            }
        }
        if (back != null) TextButton(back) { Text("Back") }
    }
}
