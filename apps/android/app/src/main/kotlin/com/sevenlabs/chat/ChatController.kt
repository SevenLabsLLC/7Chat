package com.sevenlabs.chat

import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

sealed interface Screen {
    data object Auth : Screen
    data object Communities : Screen
    data object Channels : Screen
    data object Messages : Screen
}

data class ChatUiState(
    val screen: Screen = Screen.Auth,
    val busy: Boolean = false,
    val error: String? = null,
    val notice: String? = null,
    val username: String? = null,
    val serverUrl: String = "",
    val communities: List<CommunitySummary> = emptyList(),
    val discover: List<CommunitySummary> = emptyList(),
    val communityId: String? = null,
    val communityName: String = "",
    val channels: List<ChannelSummary> = emptyList(),
    val channelName: String = "",
    val conversationId: String? = null,
    val messages: List<ChatMessage> = emptyList(),
    val nextCursor: String? = null,
    val canSend: Boolean = false,
    val slowModeSeconds: Int = 0,
    val draft: String = "",
)

/**
 * Signed-in text flow. The API decides who can read a channel and who can send.
 * This class shows the server response and does not grant a permission on its own.
 */
class ChatController(
    private val api: ChatApi,
    private val sessions: SessionStore,
    private val scope: CoroutineScope,
    private val io: CoroutineDispatcher = Dispatchers.IO,
) {
    private val _state = MutableStateFlow(ChatUiState())
    val state: StateFlow<ChatUiState> = _state.asStateFlow()
    private val gate = AtomicBoolean(false)

    @Volatile
    private var generation = 0

    fun start() {
        val saved = sessions.load() ?: return
        _state.update { it.copy(serverUrl = saved.baseUrl, username = saved.username) }
        val token = saved.token
        if (token.isNullOrBlank()) return
        _state.update { it.copy(screen = Screen.Communities, username = saved.username) }
        launchBusy { epoch -> loadCommunities(saved.baseUrl, token, epoch) }
    }

    fun updateServerUrl(value: String) {
        _state.update { it.copy(serverUrl = value) }
    }

    fun updateDraft(value: String) {
        _state.update { it.copy(draft = value.take(4000)) }
    }

    fun dismissStatus() {
        _state.update { it.copy(error = null, notice = null) }
    }

    fun login(identifier: String, password: String) {
        launchBusy { epoch ->
            val baseUrl = normalizeServerUrl(_state.value.serverUrl)
            val session = withContext(io) { api.login(baseUrl, identifier.trim(), password) }
            if (generation != epoch) return@launchBusy
            sessions.save(SavedSession(baseUrl, session.sessionToken, session.user.username))
            _state.update { it.copy(serverUrl = baseUrl, username = session.user.username, screen = Screen.Communities) }
            loadCommunities(baseUrl, session.sessionToken, epoch)
        }
    }

    fun register(email: String, username: String, password: String, displayName: String) {
        launchBusy { epoch ->
            val baseUrl = normalizeServerUrl(_state.value.serverUrl)
            val name = displayName.trim().ifBlank { null }
            val session = withContext(io) { api.register(baseUrl, email.trim(), username.trim(), password, name) }
            if (generation != epoch) return@launchBusy
            sessions.save(SavedSession(baseUrl, session.sessionToken, session.user.username))
            _state.update { it.copy(serverUrl = baseUrl, username = session.user.username, screen = Screen.Communities) }
            loadCommunities(baseUrl, session.sessionToken, epoch)
        }
    }

    fun logout() {
        generation += 1
        val epoch = generation
        val saved = sessions.load()
        val baseUrl = saved?.baseUrl ?: _state.value.serverUrl
        val token = saved?.token
        scope.launch {
            if (!token.isNullOrBlank() && baseUrl.isNotBlank()) {
                withContext(io) { runCatching { api.logout(baseUrl, token) } }
            }
            if (generation != epoch) return@launch
            sessions.save(SavedSession(baseUrl, null, null))
            _state.value = ChatUiState(serverUrl = baseUrl)
        }
    }

    fun refreshCommunities() {
        launchBusy { epoch ->
            val (baseUrl, token) = openSession(epoch) ?: return@launchBusy
            loadCommunities(baseUrl, token, epoch)
        }
    }

    fun createCommunity(name: String) {
        val trimmed = name.trim()
        if (trimmed.isEmpty()) {
            _state.update { it.copy(error = "Enter a community name") }
            return
        }
        launchBusy { epoch ->
            val (baseUrl, token) = openSession(epoch) ?: return@launchBusy
            val detail = withContext(io) { api.createCommunity(baseUrl, token, trimmed) }
            if (generation != epoch) return@launchBusy
            showCommunity(detail)
            refreshLists(baseUrl, token, epoch)
        }
    }

    fun join(communityId: String) {
        launchBusy { epoch ->
            val (baseUrl, token) = openSession(epoch) ?: return@launchBusy
            val detail = withContext(io) { api.joinCommunity(baseUrl, token, communityId) }
            if (generation != epoch) return@launchBusy
            showCommunity(detail)
            refreshLists(baseUrl, token, epoch)
        }
    }

    fun openCommunity(communityId: String) {
        launchBusy { epoch ->
            val (baseUrl, token) = openSession(epoch) ?: return@launchBusy
            val detail = withContext(io) { api.community(baseUrl, token, communityId) }
            if (generation != epoch) return@launchBusy
            showCommunity(detail)
        }
    }

    fun refreshChannels() {
        val communityId = _state.value.communityId ?: return
        openCommunity(communityId)
    }

    fun openChannel(channel: ChannelSummary) {
        when (channel.type) {
            "voice" -> _state.update {
                it.copy(
                    error = null,
                    notice = "Voice is not in this app. A device call needs a reachable LiveKit server and is a follow-up.",
                )
            }
            "forum" -> _state.update { it.copy(error = null, notice = "Forum posts are not in this app.") }
            "text" -> launchBusy { epoch ->
                val (baseUrl, token) = openSession(epoch) ?: return@launchBusy
                val access = withContext(io) { api.conversation(baseUrl, token, channel.conversationId) }
                val page = withContext(io) { api.messages(baseUrl, token, channel.conversationId, null) }
                withContext(io) { runCatching { api.markRead(baseUrl, token, channel.conversationId) } }
                if (generation != epoch) return@launchBusy
                _state.update {
                    it.copy(
                        screen = Screen.Messages,
                        channelName = channel.name,
                        conversationId = channel.conversationId,
                        messages = page.messages,
                        nextCursor = page.nextCursor,
                        canSend = access.canSend,
                        slowModeSeconds = channel.slowModeSeconds,
                        draft = "",
                    )
                }
            }
            else -> _state.update { it.copy(error = null, notice = "This channel is not a text channel.") }
        }
    }

    fun refreshMessages() {
        val conversationId = _state.value.conversationId ?: return
        launchBusy { epoch ->
            val (baseUrl, token) = openSession(epoch) ?: return@launchBusy
            val access = withContext(io) { api.conversation(baseUrl, token, conversationId) }
            val page = withContext(io) { api.messages(baseUrl, token, conversationId, null) }
            if (generation != epoch) return@launchBusy
            _state.update { it.copy(messages = page.messages, nextCursor = page.nextCursor, canSend = access.canSend) }
        }
    }

    fun loadOlder() {
        val cursor = _state.value.nextCursor ?: return
        val conversationId = _state.value.conversationId ?: return
        launchBusy { epoch ->
            val (baseUrl, token) = openSession(epoch) ?: return@launchBusy
            val page = withContext(io) { api.messages(baseUrl, token, conversationId, cursor) }
            if (generation != epoch) return@launchBusy
            _state.update { state ->
                val known = state.messages.map { it.id }.toSet()
                state.copy(
                    messages = page.messages.filter { it.id !in known } + state.messages,
                    nextCursor = page.nextCursor,
                )
            }
        }
    }

    fun send() {
        val snapshot = _state.value
        val conversationId = snapshot.conversationId ?: return
        val draft = snapshot.draft.trim()
        if (draft.isEmpty() || !snapshot.canSend) return
        launchBusy { epoch ->
            val (baseUrl, token) = openSession(epoch) ?: return@launchBusy
            val message = withContext(io) { api.sendMessage(baseUrl, token, conversationId, draft) }
            if (generation != epoch) return@launchBusy
            _state.update { state ->
                val existing = state.messages.any { it.id == message.id }
                state.copy(messages = if (existing) state.messages else state.messages + message, draft = "")
            }
        }
    }

    fun back() {
        _state.update {
            when (it.screen) {
                Screen.Messages -> it.copy(
                    screen = Screen.Channels,
                    error = null,
                    notice = null,
                    draft = "",
                    conversationId = null,
                )
                Screen.Channels -> it.copy(screen = Screen.Communities, error = null, notice = null)
                else -> it
            }
        }
    }

    private suspend fun loadCommunities(baseUrl: String, token: String, epoch: Int) {
        val mine = withContext(io) { api.communities(baseUrl, token) }
        val open = withContext(io) { api.discoverCommunities(baseUrl, token) }
        if (generation != epoch) return
        _state.update { it.copy(screen = Screen.Communities, communities = mine, discover = open) }
    }

    private suspend fun refreshLists(baseUrl: String, token: String, epoch: Int) {
        val mine = withContext(io) { runCatching { api.communities(baseUrl, token) }.getOrNull() } ?: return
        val open = withContext(io) { runCatching { api.discoverCommunities(baseUrl, token) }.getOrNull() } ?: return
        if (generation != epoch) return
        _state.update { it.copy(communities = mine, discover = open) }
    }

    private fun showCommunity(detail: CommunityDetail) {
        _state.update {
            it.copy(
                screen = Screen.Channels,
                communityId = detail.community.id,
                communityName = detail.community.name,
                channels = detail.channels.sortedBy { channel -> channel.position },
                error = null,
                notice = null,
            )
        }
    }

    private fun openSession(epoch: Int): Pair<String, String>? {
        val saved = sessions.load()
        val token = saved?.token
        val baseUrl = saved?.baseUrl
        if (token.isNullOrBlank() || baseUrl.isNullOrBlank()) {
            if (generation == epoch) {
                _state.value = ChatUiState(
                    screen = Screen.Auth,
                    serverUrl = baseUrl ?: _state.value.serverUrl,
                    error = "Sign in again.",
                )
            }
            return null
        }
        return baseUrl to token
    }

    private fun launchBusy(block: suspend (epoch: Int) -> Unit) {
        if (!gate.compareAndSet(false, true)) return
        val epoch = generation
        scope.launch {
            try {
                if (generation != epoch) return@launch
                _state.update { it.copy(busy = true, error = null, notice = null) }
                block(epoch)
            } catch (error: ApiException) {
                if (generation == epoch) onApi(error)
            } catch (error: IllegalArgumentException) {
                if (generation == epoch) _state.update { it.copy(error = error.message) }
            } catch (error: Exception) {
                if (generation == epoch) _state.update { it.copy(error = error.message ?: "Could not reach the server") }
            } finally {
                if (generation == epoch) _state.update { it.copy(busy = false) }
                gate.set(false)
            }
        }
    }

    private fun onApi(error: ApiException) {
        if (error.status == 401 && _state.value.screen != Screen.Auth) {
            val url = sessions.load()?.baseUrl ?: _state.value.serverUrl
            sessions.save(SavedSession(url, null, null))
            _state.value = ChatUiState(screen = Screen.Auth, serverUrl = url, error = "Sign in again.")
            return
        }
        _state.update { it.copy(error = error.explain()) }
    }
}

internal fun normalizeServerUrl(raw: String): String {
    val trimmed = raw.trim().trimEnd('/')
    val schemeEnd = trimmed.indexOf("://")
    if (schemeEnd <= 0) {
        throw IllegalArgumentException("Server address must start with http:// or https://")
    }
    val scheme = trimmed.substring(0, schemeEnd).lowercase()
    if (scheme != "http" && scheme != "https") {
        throw IllegalArgumentException("Server address must start with http:// or https://")
    }
    if (trimmed.any { it.isWhitespace() }) {
        throw IllegalArgumentException("Server address cannot contain spaces")
    }
    if (trimmed.substring(schemeEnd + 3).isBlank()) {
        throw IllegalArgumentException("Enter the server host")
    }
    return scheme + trimmed.substring(schemeEnd)
}
