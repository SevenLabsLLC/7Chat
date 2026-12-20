# Changelog

## Unreleased — Phase 3 messaging and social gaps

- Channel managers with `ManageCommunity` can pin and unpin messages. Either person in a direct message, and any member of a group, can pin. A conversation keeps at most 50 pins. Deleting a message removes its pin. Listing pins requires read access.
- `GET /api/v1/conversations/:id/messages?around=` returns a window around one message. Search, saved messages, notifications, and browser alerts open that message. Reply previews jump to the original.
- `POST /api/v1/conversations/:id/unread` marks a conversation unread from a message or from the latest message. The open conversation does not immediately mark itself read again.
- Message menus add copy, pin, mark unread, and jump to the replied message. The menu opens above the message list so a mouse can choose those actions. After a jump, the list can scroll away from the highlighted message. The forum composer has emoji, mention autocomplete, markdown preview, drafts, and typing on the forum conversation.
- `/u/:username` shows another person's public profile fields. This is not a deploy. Messages are not end-to-end encrypted. Files are not malware-scanned. GIF search, web push, and quiet-hour enforcement are not added.

## Unreleased — Phase 2 interface modernization

- The community rail can group communities into folders saved in this browser. Drag-and-drop and a context menu change that order. Discovery and membership are unchanged.
- Desktop channel and people lists can collapse. User controls stay at the bottom of the sidebar. `/settings` groups account, appearance, notifications, accessibility, and a voice note. Quiet hours can be saved and are still not applied.
- Context menus, rail tooltips, and shortcuts for search, settings, and the shortcut list sit beside the existing shell. This is not a deploy. Messages are not end-to-end encrypted. Files are not malware-scanned.

## Unreleased — Phase 1 authorization and session fixes

- Live message, reaction, poll, and thread events go to user rooms of people who can read that conversation. A member without `ViewChannel` no longer receives a private channel over Socket.IO.
- Logout, password reset, and staff session revoke disconnect matching sockets. Leave, kick, and ban drop that user from the community presence room.
- Email verification and password reset confirm claim the token once. Invite `maxUses` is claimed in the same transaction as membership.
- This is not a deploy. Messages are not end-to-end encrypted. Files are not malware-scanned.

## Unreleased — Seven Labs ID sign-in

- The web sign-in page can send the browser to a local Keycloak realm when `OIDC_ENABLED=true`. The API uses authorization code with S256 PKCE and then sets the existing session cookie. The flag defaults to off.
- A verified email links the Keycloak subject to the 7Chat user that already has that email. Messages and the password hash stay. An unknown email does not get an account. Staff and community roles are still 7Chat's. Android still uses the password form. This is not a change to https://chat.seven-labs.com.

## Unreleased — Android text app

- The device app in `apps/android` registers, signs in, and stores the bearer token in encrypted platform storage. It lists communities, creates or joins one, opens a text channel, and sends and reads messages. The server still checks who can read and send.
- Voice, forum posts, direct messages, and live socket updates are not in this app. A debug APK builds when the Android SDK is installed. No emulator system image is installed. This is not a store release. Messages are not end-to-end encrypted. Files are not described as scanned.

## Unreleased — Browser alerts

- The notifications page can turn on browser alerts. Permission is requested from that button, not when the app loads.
- A hidden tab alerts for a mention and for a direct message. Mute and Do not disturb apply. Quiet hours are still not applied. Replies, friend requests, group messages, and plain thread replies do not raise a browser alert.
- The alert is the page Notification API. The service worker does not cache message text and does not subscribe to push. No push service and no new key. This is not deployed.

## Unreleased — Quick switcher

- Ctrl+K or ⌘K opens a jump list of communities, channels, and direct or group conversations the signed-in user can already open. It uses the existing lists. A private channel the caller cannot view is left out.
- Escape, focus restore, and the Tab trap match the other dialogs. The panel uses the theme tokens and fits a 390px width. It does not search message text and it adds no route. This is not deployed.

## Unreleased — Message composer

- The composer has an emoji picker, mention autocomplete for people who can read that conversation, and a markdown preview of the unsent draft. `@username` is highlighted in rendered messages. Code stays literal.
- Drafts, paste, drop, and the phone Enter key are unchanged. There is no separate Enter versus Ctrl+Enter setting. This is not a GIF search. Files are not scanned. Messages are not end-to-end encrypted. This is not deployed.

## Unreleased — Appearance

- Dark, light, AMOLED, neon, and high contrast themes, plus the system color scheme. The choice is saved in this browser. The dialog shows a preview before Apply.
- A custom accent for buttons, links, and focus. It is shifted when contrast would fail. Profile accent color is unchanged.
- Shared tokens for color, spacing, type, radius, shadow, and motion. Focus rings use the ring token. Reduced motion collapses transition duration. This is not deployed.

## Unreleased — Profile and community images

- Signed-in users can upload and remove an avatar and a banner. Community icon and banner upload and removal require `ManageCommunity`.
- The file signature is checked. SVG and HTML are rejected. Bytes are re-encoded to WebP, location metadata is removed, and size variants are not enlarged past the source. A session is required to read the bytes. Replacing or removing an image deletes the previous stored file.
- Local disk remains the default. S3 is used when `STORAGE_DRIVER=s3` is already configured. Older `http(s)` URLs still render. The profile and community forms use a file picker. These files are not malware-scanned. Messages are not end-to-end encrypted.

## 0.7.0 — Milestone 7 production hardening

- API content security policy, closed unless Swagger is on. Web nginx sends frame denial, `nosniff`, and a page policy that still allows accent-color style attributes and LiveKit blob workers. API responses are `private, no-store`. Hashed assets are immutable.
- `RATE_LIMIT_REQUIRE_REDIS`. The default stays process-local. The production Compose file sets it, and a Redis outage then returns 503 for limited actions. Health still returns 200 when only Redis is down.
- `GET /api/v1/metrics` for one process. The observability profile runs Prometheus and Grafana with a provisioned dashboard. The TLS edge returns 404 for that path. Logs are not shipped.
- Postgres backup and restore scripts. Restore requires `--yes`. Redis is not archived. Local upload bytes are archived only when `UPLOAD_DIR` is a directory.
- Skip link, named theme controls, Escape to close dialogs and drawers, an offline banner, and a shell service worker. The worker does not cache the API and does not deliver push.
- `docker-compose.production.yml` and a 30-day localhost certificate script. This release does not deploy to a live host. Messages are not end-to-end encrypted, and files stay `not_scanned`.

## 0.6.0 — Milestone 6 bots and the developer platform

- Bot accounts owned by a person, with hashed tokens shown once and `Authorization: Bot`. Password login is rejected. Installing a bot adds it as a member on the default role. A private channel stays closed, and an uninstalled bot cannot post.
- Incoming webhooks for text channels. The execute path is returned once, keywords still apply, and posts are rate limited per webhook. The message shows the webhook label.
- Slash commands in text channels. The bot polls pending interactions and answers with a message. Nothing is sent to a URL the owner supplies. Unanswered commands expire after 15 minutes.
- Developer portal, community install and webhook controls, and `@7chat/sdk` methods. Outgoing callbacks, a public directory, and typed command options are not in this release. Messages are not end-to-end encrypted.

## 0.5.0 — Milestone 5 moderation

- Community warnings, timeouts, kicks, bans, unbans, and one appeal per ban. Accepting an appeal lifts the ban. A timed-out member cannot send in that community. Tests cover the send refusal, ban rejoin refusal, non-moderator 403, owner protection, and the appeal.
- Slow mode on text channels, enforced on the server. A community keyword list blocks a matching message and audits the attempt. This is not machine-learning moderation.
- Members can report a message or a user. Staff can list reports and mark them reviewed. That queue is not a trust-and-safety case system.
- Community audit log for those actions, readable with `ViewAuditLog`. Staff can read a cross-community audit list in `apps/admin`, next to the existing account list and session revoke.
- Moderation writes and reports are rate limited. A member cannot grant a role permission they do not hold. TOTP is still not implemented, so the staff app does not claim admin MFA. Messages are not end-to-end encrypted.

## 0.4.0 — Milestone 4 voice and video

- LiveKit room tokens for voice channels, direct calls, and group calls. The API secret stays on the server. Token requests are rate limited. A non-member, a member without `ViewChannel`, and a revoked session do not receive a token.
- Web controls for join, leave, mute, deafen, camera, screen share, a capture preset, reconnect, and a diagnostics panel. Speaking and connection quality come from the LiveKit room. Adaptive bitrate is not enabled.
- A signed-in route stays put while the session request is still in flight, so refreshing a voice channel does not bounce back to home.
- Compose profile `realtime` starts a self-hosted LiveKit server. TURN is not configured. Whether a browser actually joined a room is recorded in the pull request for this release.

## 0.3.0 — Milestone 3

Two branches both called this release Milestone 3. Both are in this tree.

### Messages beyond plain text

- Attachments for channel messages and direct messages. Local disk by default, S3 when `STORAGE_DRIVER=s3`. Type and size checks, per-download authorization, and `scanStatus: not_scanned`. No malware scanner runs.
- Reactions, threads with the existing read-state model, and Postgres full-text search limited to conversations the caller can read. Meilisearch is not used.
- In-app notifications for mentions, replies, and friend requests, with per-conversation mute and simple grouping. Email, browser push, and quiet hours are not delivered.
- Forum channels with posts and replies, polls with one changeable vote until close, and bookmarks.
- Web controls for those actions in the existing shell. Message text is still escaped before render.

### Mail, staff, and a bearer client

- Email verification and password reset. The API queues BullMQ jobs and `apps/worker` delivers them.
- Staff admin app to list accounts and communities and revoke sessions.
- JVM bearer client under `apps/android`, tested without an Android SDK. No APK.

TOTP, WebAuthn, and profile image upload still return 501. Messages are not end-to-end encrypted.

## 0.2.0 — Milestone 2 communities and text

- Profiles, friends, communities, roles, channel overrides, text channels, direct messages, and group conversations.
- Cursor pagination, mention rows, replies, edits, deletes, read state, and unread counts.
- Socket.IO on the API process: session handshake, message events, typing, and Redis presence with a short reconnect grace. `apps/gateway` stays a stub.
- Web shell that reads and writes those resources. Markdown is stored as source and escaped before render.
- Avatar and banner upload is not implemented. Messages are not end-to-end encrypted.

## 0.1.0 — Milestone 1 foundation

- pnpm monorepo with web, API, gateway scaffold, worker scaffold, admin placeholder, and Android README.
- NestJS API: register, login, logout, current user, Argon2id, Postgres sessions, Redis-backed auth rate limit, OpenAPI.
- Web app: dark-first theme, light tokens, sign in, register, authenticated shell without messages.
- Shared packages for types, Zod validation, env parsing, permission bits, brand tokens, and an auth SDK.
- Docker Compose for Postgres, Redis, API, and web. LiveKit, TURN, and monitoring profiles are notices only.
- Unit tests and an API integration test. Playwright config is a scaffold and is not executed in CI.

Email verification, password reset, TOTP, WebAuthn, messaging, voice, and encryption are not part of this release.
