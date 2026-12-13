package com.tldr.workspace.feature.projects.data

/** The website's project icon sheet, generated from web/dist/features/project-icons.js. */
internal data class ProjectIcon(val id: String, val label: String, val evenOdd: Boolean, val path: String)

internal val PROJECT_ICONS = listOf(
    ProjectIcon("folder", "Folder", false,
        "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"),
    ProjectIcon("board", "Board", false,
        "M4.5 4h2.5a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1 -1.5 1.5h-2.5a1.5 1.5 0 0 1 -1.5 -1.5v-13a1.5 1.5 0 0 1 1.5 -1.5ZM10.75 4h2.5a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1 -1.5 1.5h-2.5a1.5 1.5 0 0 1 -1.5 -1.5v-7a1.5 1.5 0 0 1 1.5 -1.5ZM17 4h2.5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1 -1.5 1.5h-2.5a1.5 1.5 0 0 1 -1.5 -1.5v-10a1.5 1.5 0 0 1 1.5 -1.5Z"),
    ProjectIcon("document", "Document", true,
        "M6 3h8l5 5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 8.5h3v1.6H8ZM8 12h8v1.6H8ZM8 15.5h8v1.6H8Z"),
    ProjectIcon("chat", "Chat", true,
        "M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM7.5 8.2h9v1.6h-9ZM7.5 11.6h6v1.6h-6Z"),
    ProjectIcon("calendar", "Calendar", true,
        "M7 2.5h1.8V4h6.4V2.5H17V4h1a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1ZM6 9v9h12V9ZM8 11h2.2v2.2H8ZM13.8 11H16v2.2h-2.2ZM8 14.8h2.2V17H8Z"),
    ProjectIcon("checklist", "Checklist", true,
        "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM7.2 12.2l1.3-1.3 2.1 2.1 4.9-4.9 1.3 1.3-6.200 6.200Z"),
    ProjectIcon("target", "Target", true,
        "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 2.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13ZM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7Z"),
    ProjectIcon("chart", "Chart", false,
        "M5 12h2a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1ZM11 4h2a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-14a1 1 0 0 1 1 -1ZM17 9h2a1 1 0 0 1 1 1v9a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-9a1 1 0 0 1 1 -1Z"),
    ProjectIcon("bolt", "Sprint", false,
        "M13.500 2 5 13.500h5.500L9.500 22 19 9.500h-5.800Z"),
    ProjectIcon("flag", "Roadmap", false,
        "M5 3h1.800v18H5ZM7 4.500h11l-2.600 4 2.600 4H7Z"),
    ProjectIcon("rocket", "Launch", true,
        "M12 2c3.500 2 5.500 5.600 5.500 9.500 0 1.300-.2 2.600-.6 3.800H7.100c-.4-1.200-.6-2.500-.6-3.800C6.500 7.600 8.500 4 12 2ZM12 7.800a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM6.600 13.500 4 16.500l.8 2.500 2.700-1.200ZM17.400 13.500l2.600 3-.8 2.500-2.700-1.200ZM10.200 16.500h3.600L12 21Z"),
    ProjectIcon("idea", "Idea", false,
        "M12 2.500a6.500 6.500 0 0 0-3.700 11.800c.5.400.7.800.7 1.400V17h6v-1.300c0-.6.2-1 .7-1.400A6.500 6.500 0 0 0 12 2.500ZM9.500 18.500h5v1.200a1.800 1.800 0 0 1-1.800 1.800h-1.400a1.800 1.800 0 0 1-1.800-1.800Z"),
    ProjectIcon("lab", "Experiments", true,
        "M9.500 3h5v1.600h-.8v4.300l4.700 8.300A2.300 2.300 0 0 1 16.400 21H7.600a2.300 2.300 0 0 1-2-3.800l4.700-8.300V4.600h-.8ZM8.300 15.500l-1.100 1.800h9.600l-1-1.800Z"),
    ProjectIcon("code", "Build", false,
        "M8.600 7.400 4 12l4.600 4.600 1.400-1.400L6.800 12l3.200-3.200ZM15.400 7.400 14 8.800l3.200 3.200-3.200 3.200 1.400 1.400L20 12ZM13.200 5 10 19h1.800L15 5Z"),
    ProjectIcon("book", "Library", true,
        "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3ZM8 7.500h8v1.600H8ZM8 11h6v1.600H8Z"),
    ProjectIcon("vault", "Vault", true,
        "M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 13.500a1.600 1.600 0 0 0-.8 3V18h1.600v-1.500a1.600 1.600 0 0 0-.8-3ZM8 10V7.500a4 4 0 1 1 8 0V10h-2V7.500a2 2 0 1 0-4 0V10Z"),
    ProjectIcon("team", "Team", false,
        "M5.8 8a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0ZM3 20a6 6 0 0 1 12 0ZM14.5 9a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0ZM16.200 14.300A5 5 0 0 1 21 20h-4a7.500 7.500 0 0 0-1.800-4.700Z"),
    ProjectIcon("pen", "Design", false,
        "M4 17.500 15.800 5.700l2.500 2.500L6.500 20H4ZM17.200 4.300l1.100-1.100a1.300 1.300 0 0 1 1.800 0l.7.700a1.300 1.300 0 0 1 0 1.800l-1.100 1.100Z"),
    ProjectIcon("star", "Favourite", false,
        "m12 2.800 2.700 5.600 6.100.9-4.400 4.300 1 6.100L12 16.800 6.600 19.700l1-6.100L3.200 9.300l6.100-.9Z"),
    ProjectIcon("layers", "Layers", false,
        "M12 3 3 8l9 5 9-5ZM4.500 11.200 3 12l9 5 9-5-1.500-.8L12 15.300ZM4.500 15.200 3 16l9 5 9-5-1.500-.8L12 19.300Z"),
)

private val legacyEmoji = mapOf("🚀" to "rocket", "📁" to "folder", "💡" to "idea", "🎯" to "target", "🎨" to "pen", "🧪" to "lab", "📊" to "chart", "🛠️" to "code", "🌱" to "layers", "⚡" to "bolt", "📚" to "book", "🏠" to "folder", "✈️" to "flag", "💼" to "board", "🔥" to "bolt", "🌍" to "layers", "🎧" to "chat", "🛒" to "checklist", "❤️" to "star", "⭐" to "star")

/** @return The sheet icon for a stored icon id or older emoji, or the first one. */
internal fun projectIconFor(stored: String): ProjectIcon =
    PROJECT_ICONS.firstOrNull { it.id == (legacyEmoji[stored] ?: stored) } ?: PROJECT_ICONS.first()
