package com.workflow.device.data.screensaver

data class ScreensaverItem(val id: String, val name: String, val data: String)

data class StoredScreensaver(val id: String, val name: String, val data: String, val hasFile: Boolean)

data class ScreensaverPlan(
    val downloads: List<ScreensaverItem>,
    val updates: List<ScreensaverItem>,
    val removals: List<StoredScreensaver>,
) {
    companion object {
        val FILE = Regex("^\\d{26}\\.mp4$")

        fun of(stored: List<StoredScreensaver>, server: List<ScreensaverItem>): ScreensaverPlan {
            val wanted = server.filter { FILE.matches(it.data) }.distinctBy { it.id }
            val byId = stored.associateBy { it.id }
            val downloads = wanted.filter { item ->
                val old = byId[item.id]
                old == null || old.data != item.data || !old.hasFile
            }
            val updates = wanted.filter { item ->
                val old = byId[item.id]
                old != null && item !in downloads && old.name != item.name
            }
            val keep = wanted.map { it.id }.toSet()
            return ScreensaverPlan(downloads, updates, stored.filter { it.id !in keep })
        }
    }
}
