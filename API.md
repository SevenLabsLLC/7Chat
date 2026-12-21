# HTTP API

Base path: `/api/v1`. OpenAPI UI: `/api/docs` when swagger is enabled. Zod is the validation source of truth. The Swagger document describes the same routes and is still a stub relative to a full public API.

Errors look like:

```json
{ "statusCode": 400, "error": "Bad Request", "message": "Validation failed", "issues": [{ "path": ["username"], "message": "..." }] }
```

## Health

`GET /api/v1/health`

```json
{ "status": "ok", "checks": { "database": "up", "redis": "up" } }
```

`503` when Postgres is unreachable. Redis being down does not fail the check; `checks.redis` is `down`. The response sends `Cache-Control: no-store`.

## Metrics

`GET /api/v1/metrics`

Prometheus text for this process. It reports `7chat_dependency_up`, `7chat_http_requests_total` by method and status class, and `7chat_process_resident_bytes`. Paths, user ids, and connection strings are not labels. The route is not authenticated. `docker-compose.production.yml` returns 404 for it on the public edge. A Redis outage does not change the HTTP status; the redis gauge is `0`.

Other API responses send `Cache-Control: private, no-store`.

When `RATE_LIMIT_REQUIRE_REDIS=true` and Redis is down, auth, messages, uploads, search, voice tokens, moderation, reports, slash-command polls, and webhook posts return `503` with message `Rate limits are unavailable because Redis is down`. The default is `false`, which keeps the process-local counter.

## Auth that works

### `POST /api/v1/auth/register`

Body: `email`, `username`, `password`, optional `displayName`.

Username: 3–32 characters, starts with a letter, then letters, digits, or `_`. Stored lowercase. Password: 10–128 characters with a letter and a number.

`201` returns:

```json
{
  "user": {
    "id": "cuid",
    "email": "ada@example.com",
    "username": "ada",
    "displayName": "Ada",
    "emailVerified": false,
    "createdAt": "2026-01-01T00:00:00.000Z"
  },
  "sessionToken": "base64url",
  "expiresAt": "2026-01-15T00:00:00.000Z"
}
```

Also sets cookie `7chat_session` (name configurable). `emailVerified` is false until the account confirms the verification link. Register does not mark the address verified.

`400` validation, `409` email or username taken, `429` rate limit.

### `POST /api/v1/auth/login`

Body: `identifier` (email or username), `password`.

`200` with the same session payload as register. `401` with `Invalid email/username or password` for unknown users and bad passwords.

### Seven Labs ID

Off unless `OIDC_ENABLED=true`. Password login and the Android bearer session stay as they are. The web app shows the extra button only when this flag is on. The staff app does not.

`GET /api/v1/auth/oidc` returns `{ "enabled": false }` by default. No session.

`GET /api/v1/auth/oidc/start` redirects the browser to the Keycloak authorization endpoint with S256 PKCE. The code verifier, state, and nonce are an httpOnly cookie on this host (`7chat_oidc`, path `/api/v1/auth/oidc`, ten minutes). `404` while the flag is off. If Keycloak cannot be reached, the browser is sent to `{PUBLIC_APP_URL}/sign-in?oidc=unavailable`.

`GET /api/v1/auth/oidc/callback` exchanges the code on the server, checks the ID token through `openid-client`, and sets `7chat_session`. The response is a redirect to `{PUBLIC_APP_URL}/`. The session token is not put in the URL. Keycloak access and refresh tokens are not stored and are not sent to the browser.

Linking uses the verified email, then the stored `sub`. The user id does not change, so messages and memberships stay. `staff` is not taken from the token. A missing 7Chat account is `sign-in?oidc=not_linked` and does not insert a user. An unverified email, a bot, or an email already linked to another subject does not get a session. `404` while the flag is off.

Issuer, client id, and redirect URI come from `OIDC_ISSUER`, `OIDC_CLIENT_ID` (default `7chat`), and `OIDC_REDIRECT_URI`. The redirect path is `/api/v1/auth/oidc/callback`. `http` is accepted only for `localhost` and `127.0.0.1`. Scopes are `openid email profile`. Realm roles are ignored.

### `POST /api/v1/auth/logout`

Revokes the session from the cookie or `Authorization: Bearer` and clears the cookie. Idempotent. `200` `{ "ok": true }`.

### `GET /api/v1/auth/me`

Requires the cookie or bearer token. `200` `{ "user": { ... } }`. `401` if the session is missing, unknown, expired, or revoked.

The JSON body includes `sessionToken` so a non-browser client can store it. The web app ignores that field and uses the cookie. The Android app stores that token in encrypted platform storage and sends `Authorization: Bearer` on later calls. It does not add routes. Text-channel reads and sends use the conversation routes below. The server still checks membership and channel permissions.

`user` also includes `bio`, `status` (the saved preference: `online`, `idle`, `dnd`, or `offline`), `customStatus`, `pronouns`, `accentColor`, `avatarUrl`, `bannerUrl`, `staff`, and `bot`. `staff` is assigned on the server. `bot` is true only for bot accounts created by a developer. `status` here is the preference, not live presence. Live presence is `status` on a public profile. Public profiles include `bot` as well.

## Email verification and password reset

These queue a message on the `7chat-mail` BullMQ queue. `apps/worker` delivers it. The raw token is only in the message body. Postgres stores the SHA-256 hash.

`POST /api/v1/auth/email-verification/request` requires a session. `202` `{ "ok": true, "alreadyVerified": false }`. A verified account does not send another message.

`POST /api/v1/auth/email-verification/confirm` with `{ "token" }` sets `emailVerifiedAt`. A used or expired token is `400`.

`POST /api/v1/auth/password-reset/request` with `{ "email" }` is always `202` `{ "ok": true }`. A missing account does not send mail and is not disclosed.

`POST /api/v1/auth/password-reset/confirm` with `{ "token", "password" }` sets the password and revokes that account's sessions.

Without `SMTP_URL`, the worker marks the outbox row sent and does not contact an inbox. With `SMTP_URL`, it sends through SMTP. The link host is `PUBLIC_APP_URL`.

## Staff

`staff` is a boolean on the user, default false. On API startup, emails in `STAFF_EMAILS` are marked staff. Clients cannot set the flag.

These routes require a staff session. Anyone else gets `403`. No session gets `401`.

- `GET /api/v1/admin/users` returns the latest 100 accounts. Password hashes are not included.
- `GET /api/v1/admin/communities` returns the latest 100 communities with owner username and member count.
- `POST /api/v1/admin/users/:id/revoke-sessions` revokes that account's live sessions.
- `GET /api/v1/admin/reports` returns the latest 100 message and user reports.
- `POST /api/v1/admin/reports/:id/review` marks one report reviewed. Reviewing it again stays reviewed and does not write a second audit row.
- `GET /api/v1/admin/audit` returns the latest 100 audit events across communities.

Staff sign-in is the same session as the rest of the API. TOTP is not implemented, so these routes do not require admin MFA.

## Auth that returns 501

These routes do not store TOTP or WebAuthn credentials.

- `POST /api/v1/auth/totp/setup`
- `POST /api/v1/auth/webauthn/register`

Response: `501`.

## Rate limit

Auth routes, including the 501s, share a per-IP limit (`AUTH_RATE_LIMIT_MAX` per `AUTH_RATE_LIMIT_WINDOW_SECONDS`, default 20 per 60 seconds). Responses include `X-RateLimit-Limit` and `X-RateLimit-Remaining`.

## Profiles

`PATCH /api/v1/users/me` updates any of `displayName`, `bio`, `status`, `customStatus`, `pronouns`, `accentColor`, `avatarUrl`, `bannerUrl`. URL fields must be `http` or `https`. Omitting `avatarUrl` or `bannerUrl` leaves the current value, including an older https URL or a stored upload. Setting one of those fields to a new URL or to `null` deletes the previous stored file when the previous value pointed at this API.

`GET /api/v1/users/:username` returns a public profile. `status` is the live presence value. `preference` is the saved status. Email is not included.

`POST /api/v1/users/me/avatar` and `POST /api/v1/users/me/banner` take `multipart/form-data` with a field named `file`. `DELETE` on the same paths clears that image. Both require a user session. A bot token is `403`. The response is the public user. `201` on upload, `200` on delete.

The signature must be jpeg, png, gif, or webp. SVG and HTML are `400`, including a file whose declared type is `image/svg+xml` or `text/html`. The bytes are re-encoded to WebP. Orientation is applied and location metadata is not kept. Square sizes are 64, 128, 256, and 512 when the source is at least that large, plus the source size when it is smaller than 512 and not already one of those sizes. A source smaller than 64 is stored at its own size. Nothing is enlarged. A GIF contributes its first frame. Files are not malware-scanned.

`avatarUrl` or `bannerUrl` is then `/api/v1/media/users/:userId/avatar` or `.../banner`. `GET` that path requires a session and returns `image/webp`. `?size=` picks the smallest stored variant at least that wide, or the largest stored variant when every one is smaller. `Cache-Control` is `private, no-store`. `X-Content-Type-Options` is `nosniff`. A missing image is `404`. An unsigned request is `401`.

Uploads use the same per-user limit as message attachments (`UPLOAD_RATE_LIMIT_MAX` per `UPLOAD_RATE_LIMIT_WINDOW_SECONDS`). Larger than `ATTACHMENT_MAX_BYTES` (default 8 MiB) is `400`. Storage is local disk unless `STORAGE_DRIVER=s3` is already configured. Message attachments are a different route.

## Friends

`GET /api/v1/friends` returns `friends`, `incoming`, `outgoing`, and `blocked`.

- `POST /api/v1/friends/requests` with `{ "username" }`. A reverse pending request is accepted instead of creating a second row.
- `POST /api/v1/friends/requests/:id/accept`
- `POST /api/v1/friends/requests/:id/decline`
- `DELETE /api/v1/friends/requests/:id` cancels a request you sent
- `DELETE /api/v1/friends/:id` removes a friend. `:id` is the other user's id
- `POST /api/v1/friends/blocks` with `{ "username" }`
- `DELETE /api/v1/friends/blocks/:id` removes a block you created
- `GET /api/v1/friends/mutual/:username` lists friends of both people

A block in either direction rejects a new request and a direct message.

## Communities

`GET /api/v1/communities` lists communities the caller has joined.

`GET /api/v1/communities/discover` lists up to 50 public communities.

`POST /api/v1/communities` with `name`, optional `description`, `visibility` (`public` or `private`), `iconUrl`, `bannerUrl`. The caller is stored as `ownerId`, joined as a member, and given a default `Members` role (`ViewCommunity`, `ViewChannel`, `SendMessages`) plus a `general` text channel. The response is the community detail, including `permissions` as names.

`GET /api/v1/communities/:id` returns the community, categories, and channels the caller can view, plus unread counts. A private channel is omitted. Non-members get 403.

`PATCH /api/v1/communities/:id` requires `ManageCommunity`. `iconUrl` and `bannerUrl` on create and update still accept an `http` or `https` URL. Omitting them leaves the current value. Replacing or clearing a stored image deletes the previous file. `DELETE /api/v1/communities/:id` is owner-only and deletes a stored icon and banner.

`POST /api/v1/communities/:id/icon` and `POST /api/v1/communities/:id/banner` upload a file with the same checks as a profile image. `DELETE` on those paths clears it. Both require `ManageCommunity`. A member without that permission is `403`. The response is the community detail. The stored value is `/api/v1/media/communities/:id/icon` or `.../banner`. `GET` requires a session. A public community image can be read by any signed-in user. A private community image also requires membership, and a non-member is `403`. Icon variants follow the square sizes. Banner variants use widths 480, 960, and 1440, cropped toward 3:1, and a smaller source is stored at its own size. These files are not malware-scanned.

`POST /api/v1/communities/:id/join` joins a public community. Private communities require `POST /api/v1/invites/:code/join`.

`POST /api/v1/communities/:id/leave` removes the member. The owner gets 409.

`GET /api/v1/communities/:id/members` returns members with live presence. Each member includes `timeoutUntil`, or null when they are not timed out. `owner` is true for the community owner.

Categories: `POST /api/v1/communities/:id/categories` with `{ "name" }`, `PATCH` and `DELETE` on `.../categories/:categoryId`. These require `ManageChannels`.

Channels: `POST /api/v1/communities/:id/channels` with `name`, optional `topic`, `categoryId`, `type` (`text` or `forum`, default `text`), and `private`. `private: true` writes a channel override that denies `ViewChannel` and `SendMessages` for the default role. `PATCH` and `DELETE` use `.../channels/:channelId`. A forum channel does not accept normal channel messages. Its posts are under `/api/v1/channels/:channelId/posts`. Channel summaries include `type` and `slowModeSeconds`. `slowModeSeconds` is 0 until a moderator sets it. Only text channels enforce it.

`PUT /api/v1/communities/:id/channels/:channelId/overrides` replaces overrides. Each item is `{ targetType: "role" | "member", targetId, allow: string[], deny: string[] }`. This requires `ManageChannels`. A non-owner cannot grant a permission they do not hold, and cannot grant `Administrator`.

Roles: `GET` and `POST /api/v1/communities/:id/roles`, `PATCH` and `DELETE .../roles/:roleId`. Creating or editing requires `ManageRoles`. The default role cannot be deleted. `PUT /api/v1/communities/:id/members/:userId/roles` with `{ "roleIds" }` replaces custom role assignments.

Invites: `POST /api/v1/communities/:id/invites` with optional `maxUses` and `expiresInSeconds`, `GET` the active list, `DELETE .../invites/:inviteId` revokes. These require `CreateInvite`, which the owner has and the default role does not.

Permission names: `ViewCommunity`, `SendMessages`, `ManageChannels`, `ManageCommunity`, `ManageRoles`, `ModerateMembers`, `Administrator`, `ViewChannel`, `CreateInvite`, `ViewAuditLog`.

`ViewAuditLog` reads the community audit log. It does not grant warn, timeout, kick, ban, slow mode, or keyword edits. Those need `ModerateMembers`. The owner has every bit.

## Messages

Direct messages, group conversations, and text channels share one message table.

`GET /api/v1/conversations` lists the caller's direct and group conversations with unread counts. Channel history is loaded from the channel's `conversationId`. The web quick switcher reads this list, `GET /api/v1/communities`, and `GET /api/v1/communities/:id`. A private channel stays omitted. The switcher adds no route.

`POST /api/v1/conversations` with `{ "kind": "dm", "username" }` or `{ "kind": "group", "usernames": ["a", "b"], "name": "optional" }`. A group needs two other people. A block prevents the direct message and prevents the creator from adding a blocked person.

`GET /api/v1/conversations/:id` returns `canSend` and `canPin`. `canPin` is true for a direct message or group member. In a community channel it is true only with `ManageCommunity`. Forum channels return `canPin: false`.

`GET /api/v1/conversations/:id/mention-candidates` returns `{ people }` for mention autocomplete. The caller must be able to read the conversation. Direct and group chats return their members. A channel, including a thread started there, returns community members who have `ViewChannel` in that channel. A caller who cannot read it gets 403.

`GET /api/v1/conversations/:id/messages?cursor=&limit=` returns a page of up to `limit` messages (default 50, max 100), oldest first inside the page. `nextCursor` is the id to pass to load older messages, or null. The cursor message itself is not repeated. `newerCursor` is null on this latest-page path.

`around=<messageId>` returns a window around that message, still oldest first. `nextCursor` loads older messages. `newerCursor` is the id to pass as `newer=` to load newer messages, or null when the window already includes the latest. `cursor`, `around`, and `newer` cannot be combined. A message that is not in the conversation is `404`. A caller who cannot read the conversation is `403`.

`POST /api/v1/conversations/:id/messages` with `{ "content", "replyToId": null, "attachmentIds": [] }`. Content is markdown source, up to 4000 characters. An attachment-only message may omit content. The response returns that source, not HTML. `@username` mentions that match an account are stored and returned on `mentions`. Sends are rate limited. A forum channel's conversation rejects this route.

Each message also returns `attachments`, `reactions`, `poll`, `thread`, `bookmarked`, and `pinned`. `reactions` are `{ emoji, count, userIds }`. `thread` is `{ id, replyCount, unreadCount }` or null. `bookmarked` is true only for the caller. `pinned` is true when the message is pinned in that conversation.

`PATCH /api/v1/conversations/:id/messages/:messageId` edits your own message. `DELETE` soft-deletes it. The API then returns `content: null` and `deleted: true`. The channel owner can delete someone else's message.

`POST /api/v1/conversations/:id/read` with optional `{ "messageId" }` moves the read cursor. Unread counts are messages from other people after that cursor. Thread conversations use the same route and the same read-state rows.

`POST /api/v1/conversations/:id/unread` with optional `{ "messageId" }` moves the read cursor to just before that message, or just before the latest message when the id is omitted. The caller must be able to read the conversation.

`GET /api/v1/conversations/:id/pins` returns `{ messages }` for pinned messages the caller can read, newest pin first. `PUT` and `DELETE /api/v1/conversations/:id/messages/:messageId/pin` pin or unpin. Direct and group members can pin. A channel requires `ManageCommunity`. A deleted message cannot be pinned. A conversation holds at most 50 pins. Deleting a message removes its pin.

`PUT /api/v1/conversations/:id/mute` with `{ "muted": true | false }` stores a per-conversation mute. A mute suppresses mention and reply notifications for that conversation and for threads started from its messages. The web client's browser alert for that direct message uses the same mute flag. It does not hide the messages. `GET` conversation includes `muted`.

A caller who is not a member of a direct or group conversation gets 403. A caller who cannot view a channel gets 403, including a member of the community who lacks `ViewChannel`.

## Socket.IO

Path: `/socket.io` on the API origin. The web dev server and the Compose web image proxy that path.

The handshake must carry the session cookie or `auth.token` / `Authorization: Bearer`. Otherwise the connection fails with `Authentication required`. Message, reaction, poll, and thread events are delivered to the user rooms of people who can read that conversation. A private channel is not broadcast to every community member. Logout, password reset, and staff session revoke disconnect the matching sockets.

Client events: `community:join` `{ communityId }`, `conversation:join` and `conversation:leave` `{ conversationId }`, `typing:start` `{ conversationId }`, `presence:ping`.

Server events: `ready` `{ userId }`, `message:create` and `message:update` `{ message }`, `message:delete` `{ conversationId, messageId }`, `reaction:update` `{ conversationId, messageId, reactions }`, `poll:update` `{ conversationId, messageId, actorId, optionId, poll }`, `thread:update` `{ parentConversationId, parentMessageId, threadId, replyCount, authorId }`, `pin:update` `{ conversationId, messageId, pinned }`, `notification:create` `{ notification }`, `typing` `{ conversationId, userId, displayName, active }`, `presence` `{ userId, status, customStatus }`, `realtime:error` `{ message }`.

`poll:update` omits `myOptionId`. The client that cast the vote applies `optionId` when `actorId` is itself. Other clients keep their own vote and replace the counts.

## Attachments

`POST /api/v1/conversations/:id/attachments` is `multipart/form-data` with a field named `file`. The caller must be allowed to send in that conversation. Allowed types, checked against the declared type, the extension, and the bytes: `image/jpeg`, `image/png`, `image/gif`, `image/webp`, `application/pdf`, `text/plain`. Larger than `ATTACHMENT_MAX_BYTES` (default 8 MiB) is `400`. Uploads are rate limited per user.

The response is `{ id, filename, contentType, sizeBytes, scanStatus, url }`. `scanStatus` is always `not_scanned`. Passing the file to `AttachmentScanner` records that no malware scan ran. Do not treat the file as clean.

`GET /api/v1/attachments/:id` streams the bytes after a read check. Until the file is attached to a message, only the uploader can download it. After that, the caller must be able to read the conversation. If the row stores a `communityId`, it must match the conversation's community, so a file from another community is `403`. A soft-deleted message does not serve its files. Images are `Content-Disposition: inline`. Other types are attachments. `X-Content-Type-Options: nosniff` is set.

Storage is the local directory `UPLOAD_DIR` when `STORAGE_DRIVER=local` (the default). `STORAGE_DRIVER=s3` uses `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and optional `S3_ENDPOINT` / `S3_FORCE_PATH_STYLE`. The API refuses to boot if `s3` is selected and the bucket or keys are missing. This environment used local storage.

Send the returned ids on `POST /api/v1/conversations/:id/messages` as `attachmentIds` (max 4). An id from a different conversation, a different owner, or an already attached file is `400`.

## Reactions

`PUT /api/v1/conversations/:id/messages/:messageId/reactions` with `{ "emoji" }` adds your reaction. `DELETE` with the same body removes it. Both require permission to send in the conversation. A deleted message is rejected. The response and the `reaction:update` event are `{ conversationId, messageId, reactions }`.

## Threads

`POST /api/v1/conversations/:id/messages/:messageId/threads` with `{ "content" }` starts a thread on that message, or posts into the thread if one already exists. The parent conversation must be readable and writable, and it cannot itself be a thread or a forum channel. The response is `{ threadId, message }`. The thread id is a conversation id. Listing and sending messages, and `POST .../read`, work on that id.

`GET /api/v1/conversations/:id/threads` lists threads whose parent message is in that conversation: `{ id, parentMessageId, authorName, starterExcerpt, replyCount, unreadCount }`. Unread uses the same read cursor as other conversations. Someone who cannot read the parent channel or direct message gets `403` on the thread.

## Search

`GET /api/v1/search?q=&scope=&communityId=&limit=`

Postgres `plainto_tsquery('english', q)` against a `tsvector` maintained by a trigger on `Message.content`. Meilisearch is not running. `q` is 1–100 characters. `scope` is `community` or `dm`. `communityId` limits the search to channels in that community and still requires membership. `limit` defaults to 20 and caps at 25. Search is rate limited per user.

Results are only messages in conversations the caller can read: channels where they have `ViewChannel`, threads of those channels, and direct or group conversations they belong to. A blocked direct message is omitted. Deleted messages are omitted. Forum posts are not in this index. Each hit is `{ message, kind, communityId, channelId, conversationId }`.

## Notifications

`GET /api/v1/notifications` returns `{ notifications, unreadCount }`. Kinds are `mention`, `reply`, and `friend_request`. A mention or reply is created only when the recipient can read the conversation and has not muted it. An unread row with the same `groupKey` is updated instead of inserted again. Keys are `mention:<conversationId>`, `reply:<messageId>`, and `friend_request:<actorId>`.

`POST /api/v1/notifications/:id/read` marks one. `POST /api/v1/notifications/read` marks all.

`GET /api/v1/notifications/preferences` and `PATCH` with `quietHoursStart`, `quietHoursEnd`, and `quietHoursZone` (minutes from midnight, or null). The response always includes `quietHoursEnforced: false`, `email: "not_implemented"`, and `browserPush: "not_implemented"`. A `PushSubscription` table exists and nothing writes it. No push service is called and no email is sent.

The web app can show a browser notification while that tab is hidden. A `notification:create` event whose kind is `mention` alerts for a mention. A `message:create` event alerts for a direct message from someone else. The notifications page is the only control that calls `Notification.requestPermission`. Loading the app does not ask. A profile status of `dnd` suppresses the alert. A muted direct message does not alert. Replies and friend requests stay in the in-app list. The alert is created with the page `Notification` constructor. The service worker does not receive the message text, does not cache it, and does not subscribe to push. `browserPush` stays `not_implemented`. Quiet hours stay unenforced. The user settings page can read and save those quiet-hour fields through the same preference routes. Closing the tab stops the alerts. No push key is added.

## Forums

A channel with `type: "forum"` has its own posts.

- `GET /api/v1/channels/:channelId/posts` requires `ViewChannel`
- `POST /api/v1/channels/:channelId/posts` with `{ title, content }` requires `ViewChannel` and `SendMessages`
- `GET /api/v1/channels/:channelId/posts/:postId` includes `replies`
- `POST /api/v1/channels/:channelId/posts/:postId/replies` with `{ content }`

A text channel returns `400` from these routes. A member without `ViewChannel` gets `403`. Content is markdown source. The web renderer escapes HTML before adding tags.

## Polls

`POST /api/v1/conversations/:id/polls` with `{ question, options }` creates a message whose `poll` is set. `options` is 2–8 distinct labels. The caller must be allowed to send. Forum channels reject this.

`POST /api/v1/polls/:id/votes` with `{ optionId }` stores one vote per user. Sending another option replaces the vote. That replacement is allowed until the poll is closed. A closed poll returns `409`. The caller must be allowed to send in the conversation.

`POST /api/v1/polls/:id/close` is the author, or someone with `ManageCommunity` on a channel poll. The response is the poll with counts and `myOptionId` for the caller. `voteChangeAllowed` is false after close.

## Bookmarks

`PUT /api/v1/bookmarks` with `{ messageId }` saves a message the caller can read. A missing message, a deleted message, or a conversation the caller cannot read is `404` or `403`.

`GET /api/v1/bookmarks` lists the caller's saves that they can still read. Each item is `{ message, kind, communityId, channelId, conversationId, savedAt }`.

`DELETE /api/v1/bookmarks/:id` removes the caller's save. `:id` is the message id.

## Voice and calls

LiveKit tokens are signed on the API. The response is `{ url, token, room, identity, displayName, kind, channelId, conversationId, expiresAt }`. `url` is `LIVEKIT_URL`. `token` is a short-lived JWT. The response does not include `LIVEKIT_API_KEY` or `LIVEKIT_API_SECRET`.

`POST /api/v1/channels/:channelId/voice/token` requires a live session and `ViewChannel` on a channel whose type is `voice`. A text or forum channel is `400`. A non-member or a member without `ViewChannel` is `403`. A missing or revoked session is `401`. Token requests are rate limited per user (`VOICE_TOKEN_RATE_LIMIT_MAX` per `VOICE_TOKEN_RATE_LIMIT_WINDOW_SECONDS`, default 30 per 60 seconds) and send `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` on `429`. If the API key or secret is empty, the route returns `503`.

The grant allows joining that one room, publishing, and subscribing. It does not grant room admin. The room name is `ch-` plus the channel id.

`GET /api/v1/channels/:channelId/voice` lists people who requested a token and checked in within the last 45 seconds. `POST .../heartbeat` refreshes that timestamp. `PATCH .../state` with any of `microphone`, `deafened`, `camera`, and `screen` stores what the client reported. `POST .../leave` removes the caller. Heartbeat and state return `404` if the caller has not joined. These roster fields are not proof that media is flowing. Speaking is not stored here.

`GET /api/v1/communities/:id/voice` returns `{ channels: [{ channelId, participants }] }` for voice channels the caller can view. A private voice channel is omitted.

`POST /api/v1/conversations/:id/call/token` is the same token path for a direct message or a group. The room name is `cv-` plus the conversation id. A caller who is not a member gets `403`. A block in either direction refuses a direct call. A channel or thread conversation is `400`. Leave, heartbeat, state, and `GET .../call` match the channel routes.

`voice:changed` on Socket.IO is `{ channelId, conversationId, communityId }` with no participant names. It is sent to user rooms of people who can view that channel, or to the conversation's members. Clients reload the roster routes.

Voice channels reject message writes with `400`. Camera, screen share, mute, deafen, and the quality preset are applied in the browser with the LiveKit client. The preset is a capture setting (resolution and simulcast layers). Adaptive bitrate is not enabled. There is no TURN server in this API.

## Moderation

These routes require a session. Permission failures are `403`. Validation failures are `400`. Moderation writes share a per-user limit (`MODERATION_RATE_LIMIT_MAX` per `MODERATION_RATE_LIMIT_WINDOW_SECONDS`, default 30 per 60 seconds). Reports use `REPORT_RATE_LIMIT_MAX` per `REPORT_RATE_LIMIT_WINDOW_SECONDS`, default 10 per 60 seconds. Both send `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` on `429`. If Redis is down, the counter is process-local.

A caller with `ModerateMembers` cannot target themselves. A non-owner cannot warn, timeout, kick, or ban the owner. Assigning a role still refuses a permission the caller does not hold, including when the target is the caller, and still refuses `Administrator` unless the caller is the owner.

Every completed action below writes an audit row. `GET /api/v1/communities/:id/audit` returns the latest 100 for callers with `ViewAuditLog`.

`GET /api/v1/moderation/warnings` lists warnings for the signed-in account.

`GET /api/v1/moderation/bans` lists that account's active bans, including an appeal if one was filed.

`POST /api/v1/communities/:id/warnings` with `{ userId, reason }` creates a warning. `201`.

`POST /api/v1/communities/:id/timeouts` with `{ userId, until, reason }` sets the timeout. `until` is an ISO timestamp in the future, at most 28 days ahead. A timed-out member receives `403` on channel messages, thread messages, message edits, forum posts, and forum replies in that community. Direct messages are not covered by the community timeout.

`POST /api/v1/communities/:id/kicks` with `{ userId, reason }` removes membership. The person can join again with an invite, or by joining a public community.

`POST /api/v1/communities/:id/bans` with `{ userId, reason }` stores the ban, removes membership when they are a member, and blocks the next join. An existing active ban is `409`.

`POST /api/v1/communities/:id/unbans` with `{ userId, reason? }` lifts the active ban.

`POST /api/v1/communities/:id/appeals` with `{ body }` is the banned account's one appeal. A second appeal for the same ban is `409`. The caller does not need to still be a member.

`GET /api/v1/communities/:id/appeals` lists appeals for a moderator.

`POST /api/v1/communities/:id/appeals/:appealId/accept` sets the appeal to accepted and lifts the ban. The person is not re-added as a member.

`POST /api/v1/communities/:id/appeals/:appealId/deny` keeps the ban.

`PUT /api/v1/communities/:id/channels/:channelId/slow-mode` with `{ seconds }` sets the wait for a text channel. `seconds` is 0–21600. A forum or voice channel is `400`. The server compares the author's previous message in that conversation. A message inside the window is `429` with `Slow mode is active on this channel`.

`GET /api/v1/communities/:id/keywords`, `POST` with `{ phrase }`, and `DELETE /api/v1/communities/:id/keywords/:keywordId` manage the list. Phrases are stored lowercase, 2–40 characters. A channel message, thread message, edit, forum post, or forum reply whose text contains a phrase is `400` with `This message was blocked by a community keyword`. The message row is not created. The audit action is `keyword_block`. This is not a machine-learning moderator.

`POST /api/v1/reports` with `{ targetType: "message", messageId, reason }` or `{ targetType: "user", userId, communityId?, reason }`. A message report requires that the caller can read the message. A user cannot report their own message or themselves. `communityId` on a user report requires membership. `201`.

Audit action names: `member_warn`, `member_timeout`, `member_kick`, `member_ban`, `member_unban`, `ban_rejoin_blocked`, `ban_appeal_submit`, `ban_appeal_accept`, `ban_appeal_deny`, `slow_mode_update`, `keyword_add`, `keyword_remove`, `keyword_block`, `report_create`, `report_review`.

## Bots

A bot is a user account with `bot: true`. It cannot sign in with a password. Callers send `Authorization: Bot <token>`. That header does not fall through to the session cookie. `user.bot` is true on `GET /api/v1/auth/me` and on public profiles.

These management routes need a user session. A bot token receives `403`.

`POST /api/v1/developers/bots` with `{ name, username, description? }` creates the bot. `201` returns `{ id, userId, username, displayName, description, createdAt }`. The username follows the account rules. A taken username is `409`. An owner can have 20 bots.

`GET /api/v1/developers/bots` lists the caller's bots.

`GET /api/v1/developers/bots/:id` returns the same fields plus `tokens` and `commands`. Token objects are `{ id, label, createdAt, revokedAt, lastUsedAt }`. The raw token is not included.

`PATCH /api/v1/developers/bots/:id` with `name` or `description` updates the bot. The username does not change.

`DELETE /api/v1/developers/bots/:id` deletes the bot user, its tokens, installs, and commands.

`POST /api/v1/developers/bots/:id/tokens` with optional `{ label }` returns the token metadata plus `token` once. `201`. A bot can have 5 live tokens. `DELETE /api/v1/developers/bots/:id/tokens/:tokenId` revokes one. A revoked token is `401` on later calls. Logout does not revoke bot tokens.

`POST /api/v1/developers/bots/:id/commands` with `{ name, description }` registers a slash command. The name is stored lowercase, 1–32 characters, letters, numbers, `_`, or `-`. A duplicate name on that bot is `409`. A bot can have 25 commands. `GET` lists them. `DELETE /api/v1/developers/bots/:id/commands/:commandId` removes one.

`POST /api/v1/communities/:id/bots` with `{ botId }` requires `ManageCommunity`. The bot becomes a member with the default role. It does not receive extra permissions. An active ban is `403`. Installing twice is `409`. `GET /api/v1/communities/:id/bots` lists installs for any member. `DELETE /api/v1/communities/:id/bots/:botId` removes the membership.

An installed bot can read and send where that member role allows, including the existing message routes. A private channel is omitted and a direct read is `403`. A bot token cannot join a community, create one, manage roles or channels, call friends, moderation, voice, or admin routes, or open a direct message. Friend requests and direct messages aimed at a bot are `400`.

`GET /api/v1/bots/@me/commands` and `GET /api/v1/bots/@me/interactions` require a bot token. A user session is `403`. Interactions are the pending slash commands for that bot, oldest first, at most 25. Each is `{ id, commandId, commandName, botId, communityId, channelId, conversationId, invokerId, invokerUsername, argument, createdAt }`. Rows older than 15 minutes are marked expired and are not listed.

`POST /api/v1/bots/@me/interactions/:id` with `{ content }` posts that content as the bot in the channel. `201` returns `{ message }`. Answering twice is `409`. An expired command is `409`.

## Incoming webhooks

`POST /api/v1/communities/:id/channels/:channelId/webhooks` with `{ name }` requires `ManageChannels` and a text channel. `201` returns the webhook plus `token` and `executePath` (`/api/v1/webhooks/:id/:token`) once. A forum or voice channel is `400`. A channel can have 10 live webhooks. `GET /api/v1/communities/:id/webhooks` lists `{ id, communityId, channelId, name, createdAt }` and does not include tokens. `DELETE /api/v1/communities/:id/webhooks/:webhookId` revokes one.

`POST /api/v1/webhooks/:id/:token` with `{ content, displayName? }` needs no session. `content` is 1–4000 characters. `displayName` is an optional one-line label for that post. The stored message uses the webhook name when `displayName` is omitted. `201` returns the message. `webhook` is `{ id, name }` and `author.displayName` is that label. The author id is the person who created the webhook. A missing webhook, a wrong token, and a revoked webhook are all `404`. A community keyword match is `400` and does not store the message. The route is rate limited per webhook (`WEBHOOK_RATE_LIMIT_MAX` per `WEBHOOK_RATE_LIMIT_WINDOW_SECONDS`, default 30 per 60 seconds) and sends the same rate-limit headers as other limits. Slow mode and community timeouts are not applied to webhook posts. Webhook messages cannot be edited.

The API does not POST to a URL you choose. There is no outgoing webhook.

## Slash commands

`GET /api/v1/communities/:id/commands` lists commands from installed bots. Each item includes `botId`, `name`, `description`, and when listed here `botUsername` and `botName`.

`POST /api/v1/conversations/:id/commands` with `{ name, argument?, botId? }` requires a user session and `SendMessages` in a text channel. `201` returns the interaction and does not create a message yet. An unknown command is `404`. Two installed bots with the same name and no `botId` is `409`. Direct messages, threads, forums, and voice channels are `400`. The argument is checked with the same timeout, slow mode, and keyword rules as a channel message. Invokes use the message rate-limit settings on a separate counter.

A normal message whose text is `/not-a-command` is still a message. The API does not reserve every leading slash.

## Still not in this API

Outgoing bot callbacks, a public bot directory, typed command arguments, browser push, notification email, malware scanning, anti-raid scoring, and an encryption API. Staff can list accounts, communities, reports, and audit events, and can revoke sessions and mark a report reviewed. That is not a trust-and-safety case system. Message bodies and attachment bytes are not end-to-end encrypted. Media through LiveKit is not end-to-end encrypted. Profile and community images are re-encoded WebP and are not malware-scanned. TURN, stage channels, AFK channels, and push-to-talk are not implemented. TOTP and WebAuthn are not implemented, including for staff.
