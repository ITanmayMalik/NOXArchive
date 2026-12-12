package com.tldr.workspace.feature.overview.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.unit.dp
import com.tldr.workspace.core.design.headingLabel

/**
 * Introduces the workspace with readable totals and one focused next action.
 * @param name Preferred account display name.
 * @param projectCount Number of owned projects.
 * @param openCount Number of unfinished work items.
 * @param assignedCount Number of unfinished items assigned to this member.
 * @param openWork Opens the complete work list.
 */
@Composable
internal fun WorkspaceWelcome(name: String, projectCount: Int, openCount: Int, assignedCount: Int, openWork: () -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("NOX ARCHIVE", style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(if (name.isBlank()) "A clear place for the work ahead." else "Welcome back, ${name.trim()}.",
            Modifier.headingLabel(), style = MaterialTheme.typography.headlineLarge.copy(lineBreak = LineBreak.Heading),
            fontWeight = FontWeight.SemiBold)
        Text("Pick up where you left off.", style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(4.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            WorkspaceMetric(projectCount.toString(), if (projectCount == 1) "project" else "projects")
            WorkspaceMetric(openCount.toString(), "open items")
            if (assignedCount > 0) TextButton(onClick = openWork) { Text("$assignedCount assigned to you") }
        }
    }
}

/**
 * Presents a compact, tabular workspace total without suggesting an interactive control.
 * @param value Current metric value.
 * @param label Human-readable unit.
 */
@Composable
private fun WorkspaceMetric(value: String, label: String) {
    Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surfaceContainerLow) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(value, style = MaterialTheme.typography.titleLarge.copy(fontFeatureSettings = "tnum"), fontWeight = FontWeight.SemiBold)
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
