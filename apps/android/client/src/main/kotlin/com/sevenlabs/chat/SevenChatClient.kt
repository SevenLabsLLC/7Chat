package com.sevenlabs.chat

import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.attribute.PosixFilePermission
import java.util.concurrent.TimeUnit
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/**
 * Bearer-token client for the 7Chat HTTP API.
 * The device app passes the same client an [OkHttpClient] and stores the token itself.
 * [FileTokenStore] is the JVM stand-in covered by tests. It is not device storage.
 */
class SevenChatClient(
    private val baseUrl: String,
    private val http: OkHttpClient = defaultHttp,
) {
    fun register(email: String, username: String, password: String, displayName: String? = null): AuthSession {
        return parseSession(
            send(
                "/api/v1/auth/register",
                "POST",
                json.encodeToString(RegisterBody(email, username, password, displayName?.takeIf { it.isNotBlank() })),
                token = null,
            ),
        )
    }

    fun login(identifier: String, password: String): AuthSession {
        return parseSession(
            send(
                "/api/v1/auth/login",
                "POST",
                json.encodeToString(LoginBody(identifier, password)),
                token = null,
            ),
        )
    }

    fun me(token: String): PublicUser {
        val body = send("/api/v1/auth/me", "GET", body = null, token = token)
        val user = decode<UserEnvelope>(body).user ?: throw ApiException(200, "Response did not include a user")
        return user.toPublicUser()
    }

    fun logout(token: String) {
        send("/api/v1/auth/logout", "POST", body = null, token = token)
    }

    fun communities(token: String): List<CommunitySummary> {
        return decode<CommunityListDto>(send("/api/v1/communities", "GET", body = null, token = token)).communities.map { it.toSummary() }
    }

    fun discoverCommunities(token: String): List<CommunitySummary> {
        return decode<CommunityListDto>(send("/api/v1/communities/discover", "GET", body = null, token = token)).communities.map { it.toSummary() }
    }

    fun community(token: String, communityId: String): CommunityDetail {
        return decode<CommunityDetailDto>(send("/api/v1/communities/${encode(communityId)}", "GET", body = null, token = token)).toDetail()
    }

    fun createCommunity(token: String, name: String): CommunityDetail {
        return decode<CommunityDetailDto>(
            send(
                "/api/v1/communities",
                "POST",
                json.encodeToString(CreateCommunityBody(name)),
                token,
            ),
        ).toDetail()
    }

    fun joinCommunity(token: String, communityId: String): CommunityDetail {
        return decode<CommunityDetailDto>(
            send("/api/v1/communities/${encode(communityId)}/join", "POST", body = null, token = token),
        ).toDetail()
    }

    fun conversation(token: String, conversationId: String): ConversationAccess {
        val parsed = decode<ConversationDto>(send("/api/v1/conversations/${encode(conversationId)}", "GET", body = null, token = token))
        return ConversationAccess(id = parsed.id, canSend = parsed.canSend)
    }

    fun messages(token: String, conversationId: String, cursor: String? = null, limit: Int = 50): MessagePage {
        val query = buildString {
            append("?limit=").append(limit.coerceIn(1, 100))
            if (!cursor.isNullOrBlank()) {
                append("&cursor=")
                append(URLEncoder.encode(cursor, StandardCharsets.UTF_8))
            }
        }
        val parsed = decode<MessagePageDto>(
            send("/api/v1/conversations/${encode(conversationId)}/messages$query", "GET", body = null, token = token),
        )
        return MessagePage(messages = parsed.messages.map { it.toMessage() }, nextCursor = parsed.nextCursor)
    }

    fun sendMessage(token: String, conversationId: String, content: String): ChatMessage {
        val body = send(
            "/api/v1/conversations/${encode(conversationId)}/messages",
            "POST",
            json.encodeToString(MessageBody(content)),
            token,
        )
        return decode<MessageDto>(body).toMessage()
    }

    fun markRead(token: String, conversationId: String) {
        send("/api/v1/conversations/${encode(conversationId)}/read", "POST", "{}", token)
    }

    private fun send(path: String, method: String, body: String?, token: String?): String {
        val requestBody = when {
            body != null -> body.toRequestBody(JSON)
            method == "GET" || method == "HEAD" -> null
            else -> ByteArray(0).toRequestBody(null)
        }
        val builder = Request.Builder()
            .url(baseUrl.trimEnd('/') + path)
            .header("accept", "application/json")
        if (token != null) builder.header("authorization", "Bearer $token")
        builder.method(method, requestBody)
        http.newCall(builder.build()).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (response.code !in 200..299) throw ApiException(response.code, text)
            return text
        }
    }
}

class FileTokenStore(private val path: Path) {
    fun save(token: String) {
        val parent = path.parent
        if (parent != null) Files.createDirectories(parent)
        Files.writeString(path, token)
        Files.setPosixFilePermissions(
            path,
            setOf(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE),
        )
    }

    fun load(): String? {
        if (!Files.exists(path)) return null
        return Files.readString(path).trim()
    }
}

private val JSON = "application/json; charset=utf-8".toMediaType()

private val json = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
}

private val defaultHttp: OkHttpClient = OkHttpClient.Builder()
    .followRedirects(false)
    .followSslRedirects(false)
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(30, TimeUnit.SECONDS)
    .writeTimeout(30, TimeUnit.SECONDS)
    .build()

private fun encode(value: String): String = URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20")

private inline fun <reified T> decode(body: String): T {
    try {
        return json.decodeFromString(body)
    } catch (_: SerializationException) {
        throw ApiException(200, "Response was not valid JSON")
    }
}

@Serializable
private data class RegisterBody(
    val email: String,
    val username: String,
    val password: String,
    val displayName: String? = null,
)

@Serializable
private data class LoginBody(val identifier: String, val password: String)

@Serializable
private data class CreateCommunityBody(val name: String)

@Serializable
private data class MessageBody(val content: String)

@Serializable
private data class UserDto(
    val id: String = "",
    val email: String = "",
    val username: String = "",
    val emailVerified: Boolean = false,
    val staff: Boolean = false,
) {
    fun toPublicUser() = PublicUser(id, email, username, emailVerified, staff)
}

@Serializable
private data class SessionDto(val user: UserDto? = null, val sessionToken: String = "")

@Serializable
private data class UserEnvelope(val user: UserDto? = null)

@Serializable
private data class CommunityDto(
    val id: String = "",
    val name: String = "",
    val description: String = "",
    val visibility: String = "public",
) {
    fun toSummary() = CommunitySummary(id, name, description, visibility)
}

@Serializable
private data class CommunityListDto(val communities: List<CommunityDto> = emptyList())

@Serializable
private data class ChannelDto(
    val id: String = "",
    val name: String = "",
    val type: String = "text",
    val conversationId: String = "",
    val unreadCount: Int = 0,
    val topic: String = "",
    val position: Int = 0,
    val slowModeSeconds: Int = 0,
) {
    fun toChannel() = ChannelSummary(id, name, type, conversationId, unreadCount, topic, position, slowModeSeconds)
}

@Serializable
private data class CommunityDetailDto(
    val community: CommunityDto = CommunityDto(),
    val channels: List<ChannelDto> = emptyList(),
    val permissions: List<String> = emptyList(),
) {
    fun toDetail() = CommunityDetail(community.toSummary(), channels.map { it.toChannel() }, permissions)
}

@Serializable
private data class ConversationDto(val id: String = "", val canSend: Boolean = false)

@Serializable
private data class AuthorDto(val username: String = "", val displayName: String = "")

@Serializable
private data class AttachmentDto(val filename: String = "")

@Serializable
private data class PollDto(val question: String = "")

@Serializable
private data class MessageDto(
    val id: String = "",
    val content: String? = null,
    val deleted: Boolean = false,
    val createdAt: String = "",
    val author: AuthorDto? = null,
    val attachments: List<AttachmentDto> = emptyList(),
    val poll: PollDto? = null,
) {
    fun toMessage() = ChatMessage(
        id = id,
        authorName = author?.displayName.orEmpty(),
        authorUsername = author?.username.orEmpty(),
        content = content,
        deleted = deleted,
        createdAt = createdAt,
        attachmentNames = attachments.map { it.filename }.filter { it.isNotBlank() },
        pollQuestion = poll?.question?.takeIf { it.isNotBlank() },
    )
}

@Serializable
private data class MessagePageDto(
    val messages: List<MessageDto> = emptyList(),
    val nextCursor: String? = null,
)

private fun parseSession(body: String): AuthSession {
    val parsed = decode<SessionDto>(body)
    val user = parsed.user ?: throw ApiException(200, "Response did not include a user")
    if (parsed.sessionToken.isBlank()) throw ApiException(200, "Response did not include a sessionToken")
    return AuthSession(user.toPublicUser(), parsed.sessionToken)
}
