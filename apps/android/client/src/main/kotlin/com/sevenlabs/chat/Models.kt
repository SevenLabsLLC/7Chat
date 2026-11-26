package com.sevenlabs.chat

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

data class PublicUser(
    val id: String,
    val email: String,
    val username: String,
    val emailVerified: Boolean,
    val staff: Boolean,
)

data class AuthSession(val user: PublicUser, val sessionToken: String)

data class CommunitySummary(
    val id: String,
    val name: String,
    val description: String,
    val visibility: String,
)

data class ChannelSummary(
    val id: String,
    val name: String,
    val type: String,
    val conversationId: String,
    val unreadCount: Int,
    val topic: String,
    val position: Int,
    val slowModeSeconds: Int,
)

data class CommunityDetail(
    val community: CommunitySummary,
    val channels: List<ChannelSummary>,
    val permissions: List<String>,
)

data class ChatMessage(
    val id: String,
    val authorName: String,
    val authorUsername: String,
    val content: String?,
    val deleted: Boolean,
    val createdAt: String,
    val attachmentNames: List<String> = emptyList(),
    val pollQuestion: String? = null,
)

data class MessagePage(
    val messages: List<ChatMessage>,
    val nextCursor: String?,
)

data class ConversationAccess(
    val id: String,
    val canSend: Boolean,
)

class ApiException(val status: Int, message: String) : RuntimeException(message)

private val errorJson = Json { ignoreUnknownKeys = true }

/** Readable text from an API error body. The raw body stays on [ApiException.message]. */
fun ApiException.explain(): String {
    val raw = message?.trim().orEmpty()
    if (raw.isEmpty()) return "Request failed ($status)"
    val field = try {
        (errorJson.parseToJsonElement(raw) as? JsonObject)?.get("message")
    } catch (_: Exception) {
        null
    }
    return when (field) {
        null, is JsonNull -> raw
        is JsonPrimitive -> field.content.ifBlank { raw }
        is JsonArray -> field.mapNotNull { item ->
            (item as? JsonPrimitive)?.content?.takeIf { it.isNotBlank() }
        }.joinToString(" ").ifBlank { raw }
        else -> raw
    }
}

/** Message text for the device list. Markdown stays as source. Files are not described as scanned. */
fun ChatMessage.displayText(): String {
    if (deleted) return "Deleted message"
    val lines = mutableListOf<String>()
    if (!content.isNullOrBlank()) lines += content
    attachmentNames.filter { it.isNotBlank() }.forEach { lines += "File: $it" }
    if (!pollQuestion.isNullOrBlank()) lines += "Poll: $pollQuestion"
    return lines.joinToString("\n").ifBlank { "Empty message" }
}

fun ChatMessage.authorLabel(): String = authorName.ifBlank { authorUsername }.ifBlank { "Someone" }
