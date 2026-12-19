package com.tldr.workspace.feature.account.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

private data class PlanCard(val name: String, val price: String, val features: List<String>)

/** The same plans, prices and limits as the website's Plans page. Nothing can be bought yet. */
private val plans = listOf(
    PlanCard("Free", "$0", listOf("5 projects, 5 people each", "1 MB per note · 10 MB per upload · 200 MB storage",
        "Documents, tasks and sprints", "Web and Android sync")),
    PlanCard("Premium", "$9.99 a month, or $104.99 a year", listOf("15 projects, 15 people each",
        "4 MB per note · 25 MB per upload · 2 GB storage", "Project chats, direct messages and groups",
        "Invitations and encrypted vault")),
    PlanCard("Business", "$24.99 per seat a month, or $274.99 a year", listOf("Unlimited projects, up to 50 people each",
        "8 MB per note · 50 MB per upload · 10 GB storage", "Everything in Premium")),
    PlanCard("Unlimited Solo", "$29.99 a month, or $299.99 the first year", listOf("Unlimited projects, up to 50 people each, invitations and group chats",
        "8 MB per note · 50 MB per upload · 5 GB storage", "Project chats and encrypted vault")),
)

@Composable
internal fun PlansDialog(current: String, close: () -> Unit) {
    AlertDialog(
        onDismissRequest = close,
        title = { Text("Plans") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                plans.forEach { plan ->
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(plan.name + if (current.startsWith("${plan.name} ·")) " (your plan)" else "",
                            style = MaterialTheme.typography.titleSmall)
                        Text(plan.price, style = MaterialTheme.typography.bodyMedium)
                        plan.features.forEach { Text("• $it", style = MaterialTheme.typography.bodySmall) }
                    }
                }
                Text("Payments aren't available yet.", style = MaterialTheme.typography.bodySmall)
            }
        },
        confirmButton = { TextButton(close) { Text("Close") } },
    )
}
