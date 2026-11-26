package com.sevenlabs.chat

data class SavedSession(
    val baseUrl: String,
    val token: String?,
    val username: String?,
)

interface SessionStore {
    fun load(): SavedSession?

    fun save(session: SavedSession)
}
