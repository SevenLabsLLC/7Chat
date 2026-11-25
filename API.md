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

`503` when Postgres is unreachable. Redis being down does not fail the check; `checks.redis` is `down`.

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

Also sets cookie `7chat_session` (name configurable). `emailVerified` is always false in Milestone 1 because verification does not send mail.

`400` validation, `409` email or username taken, `429` rate limit.

### `POST /api/v1/auth/login`

Body: `identifier` (email or username), `password`.

`200` with the same session payload as register. `401` with `Invalid email/username or password` for unknown users and bad passwords.

### `POST /api/v1/auth/logout`

Revokes the session from the cookie or `Authorization: Bearer` and clears the cookie. Idempotent. `200` `{ "ok": true }`.

### `GET /api/v1/auth/me`

Requires the cookie or bearer token. `200` `{ "user": { ... } }`. `401` if the session is missing, unknown, expired, or revoked.

The JSON body includes `sessionToken` so a non-browser client can store it. The web app ignores that field and uses the cookie.

`user` also includes `bio`, `status` (the saved preference: `online`, `idle`, `dnd`, or `offline`), `customStatus`, `pronouns`, `accentColor`, `avatarUrl`, `bannerUrl`, and `staff`. `staff` is assigned on the server. `status` here is the preference, not live presence. Live presence is `status` on a public profile.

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

## Auth that returns 501

These routes do not store TOTP or WebAuthn credentials.

- `POST /api/v1/auth/totp/setup`
- `POST /api/v1/auth/webauthn/register`

Response: `501`.

## Rate limit

Auth routes, including the 501s, share a per-IP limit (`AUTH_RATE_LIMIT_MAX` per `AUTH_RATE_LIMIT_WINDOW_SECONDS`, default 20 per 60 seconds). Responses include `X-RateLimit-Limit` and `X-RateLimit-Remaining`.

## Profiles

`PATCH /api/v1/users/me` updates any of `displayName`, `bio`, `status`, `customStatus`, `pronouns`, `accentColor`, `avatarUrl`, `bannerUrl`. URLs must be `http` or `https`.

`GET /api/v1/users/:username` returns a public profile. `status` is the live presence value. `preference` is the saved status. Email is not included.

`POST /api/v1/users/me/media` returns `501`. Object storage upload is not implemented. Set `avatarUrl` or `bannerUrl` instead.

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

`PATCH /api/v1/communities/:id` requires `ManageCommunity`. `DELETE /api/v1/communities/:id` is owner-only.

`POST /api/v1/communities/:id/join` joins a public community. Private communities require `POST /api/v1/invites/:code/join`.

`POST /api/v1/communities/:id/leave` removes the member. The owner gets 409.

`GET /api/v1/communities/:id/members` returns members with live presence.

Categories: `POST /api/v1/communities/:id/categories` with `{ "name" }`, `PATCH` and `DELETE` on `.../categories/:categoryId`. These require `ManageChannels`.

Channels: `POST /api/v1/communities/:id/channels` with `name`, optional `topic`, `categoryId`, and `private`. `private: true` writes a channel override that denies `ViewChannel` and `SendMessages` for the default role. `PATCH` and `DELETE` use `.../channels/:channelId`.

`PUT /api/v1/communities/:id/channels/:channelId/overrides` replaces overrides. Each item is `{ targetType: "role" | "member", targetId, allow: string[], deny: string[] }`. This requires `ManageChannels`. A non-owner cannot grant a permission they do not hold, and cannot grant `Administrator`.

Roles: `GET` and `POST /api/v1/communities/:id/roles`, `PATCH` and `DELETE .../roles/:roleId`. Creating or editing requires `ManageRoles`. The default role cannot be deleted. `PUT /api/v1/communities/:id/members/:userId/roles` with `{ "roleIds" }` replaces custom role assignments.

Invites: `POST /api/v1/communities/:id/invites` with optional `maxUses` and `expiresInSeconds`, `GET` the active list, `DELETE .../invites/:inviteId` revokes. These require `CreateInvite`, which the owner has and the default role does not.

Permission names: `ViewCommunity`, `SendMessages`, `ManageChannels`, `ManageCommunity`, `ManageRoles`, `ModerateMembers`, `Administrator`, `ViewChannel`, `CreateInvite`.

## Messages

Direct messages, group conversations, and text channels share one message table.

`GET /api/v1/conversations` lists the caller's direct and group conversations with unread counts. Channel history is loaded from the channel's `conversationId`.

`POST /api/v1/conversations` with `{ "kind": "dm", "username" }` or `{ "kind": "group", "usernames": ["a", "b"], "name": "optional" }`. A group needs two other people. A block prevents the direct message and prevents the creator from adding a blocked person.

`GET /api/v1/conversations/:id` returns `canSend`.

`GET /api/v1/conversations/:id/messages?cursor=&limit=` returns a page of up to `limit` messages (default 50, max 100), oldest first inside the page. `nextCursor` is the id to pass to load older messages, or null. The cursor message itself is not repeated.

`POST /api/v1/conversations/:id/messages` with `{ "content", "replyToId": null }`. Content is 1–4000 characters of markdown source. The response returns that source, not HTML. `@username` mentions that match an account are stored and returned on `mentions`. Sends are rate limited.

`PATCH /api/v1/conversations/:id/messages/:messageId` edits your own message. `DELETE` soft-deletes it. The API then returns `content: null` and `deleted: true`. The channel owner can delete someone else's message.

`POST /api/v1/conversations/:id/read` with optional `{ "messageId" }` moves the read cursor. Unread counts are messages from other people after that cursor.

A caller who is not a member of a direct or group conversation gets 403. A caller who cannot view a channel gets 403, including a member of the community who lacks `ViewChannel`.

## Socket.IO

Path: `/socket.io` on the API origin. The web dev server and the Compose web image proxy that path.

The handshake must carry the session cookie or `auth.token` / `Authorization: Bearer`. Otherwise the connection fails with `Authentication required`.

Client events: `community:join` `{ communityId }`, `conversation:join` and `conversation:leave` `{ conversationId }`, `typing:start` `{ conversationId }`, `presence:ping`.

Server events: `ready` `{ userId }`, `message:create` and `message:update` `{ message }`, `message:delete` `{ conversationId, messageId }`, `typing` `{ conversationId, userId, displayName, active }`, `presence` `{ userId, status, customStatus }`, `realtime:error` `{ message }`.

## Still not in this API

Voice, bots, admin actions, attachments, and an encryption API. Message bodies are plaintext in Postgres.
