package com.sevenlabs.chat

import com.sun.net.httpserver.HttpServer
import java.net.InetSocketAddress
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class ClientApiTest {
    @Test
    fun `message text keeps files and polls and does not describe a scan`() {
        val message = ChatMessage(
            id = "m",
            authorName = "Ada",
            authorUsername = "ada",
            content = "hello",
            deleted = false,
            createdAt = "2026-01-01T00:00:00.000Z",
            attachmentNames = listOf("notes.txt"),
            pollQuestion = "Ship it?",
        )
        assertEquals("hello\nFile: notes.txt\nPoll: Ship it?", message.displayText())
        assertEquals("Ada", message.authorLabel())
        assertEquals("Deleted message", message.copy(deleted = true, content = "secret").displayText())
        assertFalse(message.displayText().contains("scanned"))
    }

    @Test
    fun `api errors use the message field`() {
        val denied = ApiException(403, """{"statusCode":403,"message":"You cannot send messages in this channel"}""")
        assertEquals("You cannot send messages in this channel", denied.explain())
        val invalid = ApiException(
            400,
            """{"message":["Username must start with a letter","Password must include a letter and a number"]}""",
        )
        assertEquals(
            "Username must start with a letter Password must include a letter and a number",
            invalid.explain(),
        )
    }

    @Test
    fun `register omits an empty display name and later calls send the bearer token`() {
        val seen = mutableListOf<Triple<String, String, String?>>()
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { exchange ->
            val requestBody = exchange.requestBody.use { it.readBytes() }.decodeToString()
            seen += Triple(exchange.requestMethod, exchange.requestURI.toString(), exchange.requestHeaders.getFirst("Authorization"))
            val body = when {
                exchange.requestURI.path == "/api/v1/auth/register" -> {
                    assertFalse(requestBody.contains("displayName"))
                    assertTrue(requestBody.contains("\"email\":\"ada@example.com\""))
                    """{"user":{"id":"u1","email":"ada@example.com","username":"ada","emailVerified":false,"staff":false},"sessionToken":"secret-token"}"""
                }
                exchange.requestURI.path == "/api/v1/communities" && exchange.requestMethod == "GET" ->
                    """{"communities":[{"id":"c1","name":"Lab","description":"A lab","visibility":"private"}]}"""
                exchange.requestURI.path == "/api/v1/communities/c1" ->
                    """{"community":{"id":"c1","name":"Lab","description":"A lab","visibility":"private"},"channels":[{"id":"ch1","name":"general","type":"text","conversationId":"conv","unreadCount":2,"topic":"Hello","position":1,"slowModeSeconds":5}],"permissions":["ViewChannel","SendMessages"],"categories":[]}"""
                exchange.requestURI.path == "/api/v1/conversations/conv/messages" && exchange.requestMethod == "GET" -> {
                    assertEquals("50", exchange.requestURI.query.substringAfter("limit=").substringBefore("&"))
                    """{"messages":[{"id":"m1","content":null,"deleted":true,"createdAt":"2026-01-01T00:00:00.000Z","author":{"username":"ada","displayName":"Ada"},"attachments":[],"poll":null},{"id":"m2","content":"hello","deleted":false,"createdAt":"2026-01-01T00:01:00.000Z","author":{"username":"ada","displayName":"Ada"},"attachments":[{"filename":"notes.txt","scanStatus":"not_scanned"}],"poll":{"question":"Ship it?"}}],"nextCursor":null}"""
                }
                exchange.requestURI.path == "/api/v1/conversations/conv/messages" && exchange.requestMethod == "POST" -> {
                    assertEquals("""{"content":"say \"hi\""}""", requestBody)
                    """{"id":"m3","content":"say \"hi\"","deleted":false,"createdAt":"2026-01-01T00:02:00.000Z","author":{"username":"ada","displayName":"Ada"}}"""
                }
                exchange.requestURI.path == "/api/v1/conversations/conv/read" -> """{"ok":true}"""
                else -> """{"ok":true}"""
            }
            val bytes = body.toByteArray()
            exchange.sendResponseHeaders(200, bytes.size.toLong())
            exchange.responseBody.use { it.write(bytes) }
        }
        server.start()
        try {
            val client = SevenChatClient("http://127.0.0.1:${server.address.port}")
            val session = client.register("ada@example.com", "ada", "correcthorse1")
            assertEquals("secret-token", session.sessionToken)
            val communities = client.communities(session.sessionToken)
            assertEquals("Lab", communities.single().name)
            assertEquals("private", communities.single().visibility)
            val detail = client.community(session.sessionToken, "c1")
            assertEquals(listOf("ViewChannel", "SendMessages"), detail.permissions)
            assertEquals(5, detail.channels.single().slowModeSeconds)
            assertEquals("conv", detail.channels.single().conversationId)
            val page = client.messages(session.sessionToken, "conv")
            assertEquals("Deleted message", page.messages[0].displayText())
            assertEquals("hello\nFile: notes.txt\nPoll: Ship it?", page.messages[1].displayText())
            assertFalse(page.messages[1].displayText().contains("scanned"))
            val sent = client.sendMessage(session.sessionToken, "conv", "say \"hi\"")
            assertEquals("say \"hi\"", sent.content)
            client.markRead(session.sessionToken, "conv")
        } finally {
            server.stop(0)
        }
        assertEquals(null, seen[0].third)
        assertTrue(seen.drop(1).all { it.third == "Bearer secret-token" })
        assertEquals("/api/v1/conversations/conv/read", seen.last().second)
    }
}
