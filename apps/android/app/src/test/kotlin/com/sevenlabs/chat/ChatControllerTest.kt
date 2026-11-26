package com.sevenlabs.chat

import com.sevenlabs.chat.ui.formatMessageTime
import java.time.ZoneId
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest

@OptIn(ExperimentalCoroutinesApi::class)

class ChatControllerTest {
    @Test
    fun `sign in stores the bearer token and lists communities`() = runTest {
        val api = FakeApi()
        val sessions = MemorySessionStore()
        val controller = controller(api, sessions)
        controller.updateServerUrl("http://127.0.0.1:3001/")
        controller.login(" ada ", "correcthorse1")
        advanceUntilIdle()
        assertEquals(Screen.Communities, controller.state.value.screen)
        assertEquals("http://127.0.0.1:3001", sessions.load()?.baseUrl)
        assertEquals("secret-token", sessions.load()?.token)
        assertEquals("ada", controller.state.value.username)
        assertEquals("Lab", controller.state.value.communities.single().name)
        assertEquals(1, api.loginCalls)
    }

    @Test
    fun `register drops a blank display name`() = runTest {
        val api = FakeApi()
        val sessions = MemorySessionStore()
        val controller = controller(api, sessions)
        controller.updateServerUrl("http://10.0.2.2:3001")
        controller.register(" Ada@Example.com ", " Ada ", "correcthorse1", "  ")
        advanceUntilIdle()
        assertEquals("secret-token", sessions.load()?.token)
        assertNull(api.lastDisplayName)
        assertEquals("Ada@Example.com", api.lastEmail)
    }

    @Test
    fun `a bad server address does not call the api`() = runTest {
        val api = FakeApi()
        val controller = controller(api, MemorySessionStore())
        controller.updateServerUrl("ftp://example")
        controller.login("ada", "correcthorse1")
        advanceUntilIdle()
        assertEquals(Screen.Auth, controller.state.value.screen)
        assertEquals(0, api.loginCalls)
        assertTrue(controller.state.value.error!!.contains("http://"))
    }

    @Test
    fun `a saved session opens communities and a rejected session signs out`() = runTest {
        val api = FakeApi()
        val sessions = MemorySessionStore()
        sessions.save(SavedSession("http://127.0.0.1:3001", "secret-token", "ada"))
        val controller = controller(api, sessions)
        controller.start()
        advanceUntilIdle()
        assertEquals(Screen.Communities, controller.state.value.screen)
        api.communitiesError = ApiException(401, """{"message":"Unauthorized"}""")
        controller.refreshCommunities()
        advanceUntilIdle()
        assertEquals(Screen.Auth, controller.state.value.screen)
        assertEquals("Sign in again.", controller.state.value.error)
        assertNull(sessions.load()?.token)
        assertEquals("http://127.0.0.1:3001", sessions.load()?.baseUrl)
    }

    @Test
    fun `opening a community sorts channels and a text channel loads messages`() = runTest {
        val api = FakeApi()
        val sessions = MemorySessionStore()
        val controller = controller(api, sessions)
        signIn(controller)
        controller.openCommunity("c1")
        advanceUntilIdle()
        assertEquals(listOf("general", "ideas", "voice-room"), controller.state.value.channels.map { it.name })
        controller.openChannel(controller.state.value.channels.first())
        advanceUntilIdle()
        assertEquals(Screen.Messages, controller.state.value.screen)
        assertEquals("hello", controller.state.value.messages.single().content)
        assertEquals(true, controller.state.value.canSend)
        assertEquals(5, controller.state.value.slowModeSeconds)
        assertEquals(1, api.markReadCalls)
        assertEquals("secret-token", api.lastToken)
    }

    @Test
    fun `voice and forum channels do not load messages`() = runTest {
        val api = FakeApi()
        val controller = controller(api, MemorySessionStore())
        signIn(controller)
        controller.openCommunity("c1")
        advanceUntilIdle()
        val voice = controller.state.value.channels.first { it.type == "voice" }
        val forum = controller.state.value.channels.first { it.type == "forum" }
        controller.openChannel(voice)
        controller.openChannel(forum)
        advanceUntilIdle()
        assertEquals(Screen.Channels, controller.state.value.screen)
        assertEquals(0, api.messageCalls)
        assertTrue(controller.state.value.notice!!.contains("Forum"))
    }

    @Test
    fun `send appends the saved message and a refusal keeps the draft`() = runTest {
        val api = FakeApi()
        val sessions = MemorySessionStore()
        val controller = controller(api, sessions)
        signIn(controller)
        controller.openCommunity("c1")
        advanceUntilIdle()
        controller.openChannel(controller.state.value.channels.first { it.type == "text" })
        advanceUntilIdle()
        controller.updateDraft("  hello there  ")
        controller.send()
        advanceUntilIdle()
        assertEquals("hello there", controller.state.value.messages.last().content)
        assertEquals("", controller.state.value.draft)
        assertEquals("hello there", api.sent.single())
        api.sendError = ApiException(403, """{"message":"You cannot send messages in this channel"}""")
        controller.updateDraft("nope")
        controller.send()
        advanceUntilIdle()
        assertEquals(Screen.Messages, controller.state.value.screen)
        assertEquals("You cannot send messages in this channel", controller.state.value.error)
        assertEquals("nope", controller.state.value.draft)
        assertEquals("secret-token", sessions.load()?.token)
    }

    @Test
    fun `a channel the server closed does not send`() = runTest {
        val api = FakeApi()
        api.canSend = false
        val controller = controller(api, MemorySessionStore())
        signIn(controller)
        controller.openCommunity("c1")
        advanceUntilIdle()
        controller.openChannel(controller.state.value.channels.first { it.type == "text" })
        advanceUntilIdle()
        controller.updateDraft("hello")
        controller.send()
        advanceUntilIdle()
        assertEquals(0, api.sendCalls)
        assertEquals("hello", controller.state.value.draft)
        assertEquals(false, controller.state.value.canSend)
    }

    @Test
    fun `a hidden channel surfaces the server refusal`() = runTest {
        val api = FakeApi()
        val controller = controller(api, MemorySessionStore())
        signIn(controller)
        controller.openCommunity("c1")
        advanceUntilIdle()
        api.messagesError = ApiException(403, """{"message":"You cannot view this channel"}""")
        controller.openChannel(controller.state.value.channels.first { it.type == "text" })
        advanceUntilIdle()
        assertEquals(Screen.Channels, controller.state.value.screen)
        assertEquals("You cannot view this channel", controller.state.value.error)
    }

    @Test
    fun `older messages are prepended and back returns to the channel list`() = runTest {
        val api = FakeApi()
        val controller = controller(api, MemorySessionStore())
        signIn(controller)
        controller.openCommunity("c1")
        advanceUntilIdle()
        controller.openChannel(controller.state.value.channels.first { it.type == "text" })
        advanceUntilIdle()
        controller.loadOlder()
        advanceUntilIdle()
        assertEquals(listOf("m0", "m1"), controller.state.value.messages.map { it.id })
        controller.back()
        assertEquals(Screen.Channels, controller.state.value.screen)
    }

    @Test
    fun `creating a community opens its text channel list`() = runTest {
        val api = FakeApi()
        val controller = controller(api, MemorySessionStore())
        signIn(controller)
        controller.createCommunity("  Lab  ")
        advanceUntilIdle()
        assertEquals(Screen.Channels, controller.state.value.screen)
        assertEquals("Lab", controller.state.value.communityName)
        assertEquals("general", controller.state.value.channels.single().name)
    }

    @Test
    fun `message times use the device zone`() {
        assertEquals(
            "Jun 1, 11:30",
            formatMessageTime("2026-06-01T15:30:00.000Z", ZoneId.of("America/New_York")),
        )
        assertEquals("not-a-time", formatMessageTime("not-a-time", ZoneId.of("UTC")))
    }

    private fun TestScope.controller(api: FakeApi, sessions: MemorySessionStore): ChatController {
        return ChatController(api, sessions, this, UnconfinedTestDispatcher(testScheduler))
    }

    private fun TestScope.signIn(controller: ChatController) {
        controller.updateServerUrl("http://127.0.0.1:3001")
        controller.login("ada", "correcthorse1")
        advanceUntilIdle()
    }
}

private class MemorySessionStore : SessionStore {
    private var saved: SavedSession? = null

    override fun load(): SavedSession? = saved

    override fun save(session: SavedSession) {
        saved = session
    }
}

private class FakeApi : ChatApi {
    var loginCalls = 0
    var messageCalls = 0
    var sendCalls = 0
    var markReadCalls = 0
    var canSend = true
    var lastToken: String? = null
    var lastDisplayName: String? = "unset"
    var lastEmail: String? = null
    var communitiesError: ApiException? = null
    var messagesError: ApiException? = null
    var sendError: ApiException? = null
    val sent = mutableListOf<String>()

    private val session = AuthSession(PublicUser("u1", "a@example.com", "ada", false, false), "secret-token")
    private val text = ChannelSummary("a", "general", "text", "conv", 1, "Hello", 0, 5)
    private val forum = ChannelSummary("c", "ideas", "forum", "forum", 0, "", 1, 0)
    private val voice = ChannelSummary("b", "voice-room", "voice", "voice", 0, "", 2, 0)

    override fun register(baseUrl: String, email: String, username: String, password: String, displayName: String?): AuthSession {
        lastEmail = email
        lastDisplayName = displayName
        return session
    }

    override fun login(baseUrl: String, identifier: String, password: String): AuthSession {
        loginCalls += 1
        return session
    }

    override fun logout(baseUrl: String, token: String) = Unit

    override fun communities(baseUrl: String, token: String): List<CommunitySummary> {
        lastToken = token
        communitiesError?.let { throw it }
        return listOf(CommunitySummary("c1", "Lab", "A lab", "public"))
    }

    override fun discoverCommunities(baseUrl: String, token: String): List<CommunitySummary> {
        return listOf(CommunitySummary("c2", "Open", "", "public"))
    }

    override fun community(baseUrl: String, token: String, communityId: String): CommunityDetail {
        lastToken = token
        return CommunityDetail(
            CommunitySummary(communityId, "Lab", "", "public"),
            listOf(voice, text, forum),
            listOf("ViewChannel", "SendMessages"),
        )
    }

    override fun createCommunity(baseUrl: String, token: String, name: String): CommunityDetail {
        return CommunityDetail(
            CommunitySummary("c-new", name, "", "public"),
            listOf(text.copy(id = "new-general")),
            listOf("SendMessages"),
        )
    }

    override fun joinCommunity(baseUrl: String, token: String, communityId: String): CommunityDetail {
        return community(baseUrl, token, communityId)
    }

    override fun conversation(baseUrl: String, token: String, conversationId: String): ConversationAccess {
        lastToken = token
        return ConversationAccess(conversationId, canSend)
    }

    override fun messages(baseUrl: String, token: String, conversationId: String, cursor: String?): MessagePage {
        messageCalls += 1
        lastToken = token
        messagesError?.let { throw it }
        if (cursor != null) {
            return MessagePage(
                listOf(ChatMessage("m0", "Ada", "ada", "older", false, "2026-06-01T15:00:00.000Z")),
                null,
            )
        }
        return MessagePage(
            listOf(ChatMessage("m1", "Ada", "ada", "hello", false, "2026-06-01T15:30:00.000Z")),
            "older-cursor",
        )
    }

    override fun sendMessage(baseUrl: String, token: String, conversationId: String, content: String): ChatMessage {
        sendCalls += 1
        lastToken = token
        sent += content
        sendError?.let { throw it }
        return ChatMessage("sent-$sendCalls", "Ada", "ada", content, false, "2026-06-01T15:31:00.000Z")
    }

    override fun markRead(baseUrl: String, token: String, conversationId: String) {
        markReadCalls += 1
        lastToken = token
    }
}
