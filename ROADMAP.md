# Roadmap

Status below describes the code in this repository. Milestone 1 and Milestone 2 record what those releases shipped. Milestone 7 hardening, later web-shell work, profile images, appearance, the composer, the quick switcher, browser alerts, the Android text app, and optional Seven Labs ID sign-in are also in the tree. A checked item is in the tree. Unchecked items are not built. Phase 1 of the later overhaul is the audit and the authorization fixes in [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md). Phase 3 adds pinned messages, jump-to-message, and mark unread.

## Milestone 1 — Foundation

Status: complete for the items checked here. Verification commands and results are in the pull request.

- [x] pnpm workspace monorepo (`apps/*`, `packages/*`, `infrastructure/`, docs, Compose)
- [x] NestJS API with Prisma, PostgreSQL, and a Redis client
- [x] Register, login, logout, current user
- [x] Argon2id password hashing
- [x] httpOnly session cookie for the web app, plus a bearer token on the same server-side session
- [x] Zod validation on auth bodies
- [x] CORS allowlist and an auth rate-limit hook
- [x] Server-side permission bits and a guard. Community roles that assign those bits arrived in Milestone 2
- [x] OpenAPI/Swagger for the routes that exist
- [x] Web sign-in, register, and authenticated shell. Message views arrived in Milestone 2
- [x] Shared packages used by the API, web, gateway, and worker
- [x] Unit tests for validation, hashing, and permissions; API integration test for register and login
- [x] GitHub Actions typecheck and test workflow
- [x] Playwright config scaffold only (browsers not installed, spec skipped, CI does not run it)
- [x] Email verification, password reset, TOTP, and WebAuthn: Prisma models and HTTP routes. Verification and reset are implemented in Milestone 3. TOTP and WebAuthn still return 501
- [x] Gateway scaffold that exits after printing its status. The API depends on Socket.IO as of Milestone 2. The worker consumes BullMQ mail jobs as of Milestone 3
- [x] Docker Compose definition for Postgres, Redis, API, and web. Planned LiveKit, TURN, and monitoring profiles are notices, not products

## Milestone 2 — Communities and text

Status: the items below are implemented and covered by tests that were run, or by a browser pass of the main web path. Unchecked items in later sections are not built.

- [x] Profiles: display name, bio, status preference (online, idle, dnd, offline), custom status, optional pronouns, accent color. Milestone 2 stored avatar and banner as URL fields. Direct upload is in the profile images section below
- [x] Friends: request, accept, decline, cancel, remove, block, and mutual friends for two users
- [x] Communities: create, icon and banner URL fields, public or private, invite create / revoke / join, categories, text channels, leave, owner stored on the community. Discovery is a list of public communities
- [x] Permissions: owner bypass, default member role, custom roles, explicit allow and deny, channel overrides. Enforced on the server for reads and writes. A member without access cannot read or post in a private channel and cannot manage roles
- [x] Text: send, edit, delete, reply, cursor pagination, mention records. Markdown is stored as source. The web renderer escapes raw HTML before it adds any tags
- [x] Typing indicators and message create / update / delete events on an authenticated Socket.IO connection in the API process
- [x] Read state and unread counts per channel and per direct or group conversation
- [x] Direct messages and group conversations use the same message model. Membership is checked on read and write. A block stops a direct message
- [x] Presence stored in Redis from the socket connection and shown in the member list. A dropped socket keeps the previous status for 20 seconds so a reconnect does not flicker offline. If Redis is down, presence is process-local
- [x] Web navigation: community rail, channel sidebar, virtualized message list with cursor pages, composer, member list, friends, direct messages. Dark theme is the default. Light theme still works. Below the `lg` breakpoint the rail and sidebar are a drawer, not a squeezed desktop layout
- [x] `apps/gateway` stays a stub. Realtime is in the NestJS process so the socket uses the same session and permission checks as HTTP. The gateway package is the later fanout seam, not a second server

Not in Milestone 2, and not claimed there: attachments, reactions, threads, search, forums, polls, bookmarks, voice, video, LiveKit, moderation actions, bots, the admin dashboard, Android, email verification, TOTP, WebAuthn, object-storage upload, and end-to-end encryption. Milestone 3 adds the message features and the mail, staff, and bearer client in the next sections. Avatar upload was not part of Milestone 2.

## Milestone 3 — Messages beyond plain text

Status: the items below are implemented and covered by integration tests that were run, plus a browser pass of the web path. Search uses Postgres full-text search. Meilisearch is not running. Uploaded files are stored on the local filesystem unless `STORAGE_DRIVER=s3` is configured. Nothing in this milestone scans files for malware.

- [x] Attachments on channel messages and direct messages. Type and size are checked. Metadata is in Postgres. Every download checks that the caller can read that conversation, and a file from another community is refused. `scanStatus` is `not_scanned`
- [x] Emoji reactions add and remove, with `SendMessages` required, and `reaction:update` on the existing Socket.IO server
- [x] Threads started from a message. Replies, listing, and unread counts use the same read-state rows as other conversations. A person who cannot read the parent conversation cannot read the thread
- [x] Message search across communities and direct messages the caller can read. A private channel the caller cannot view is excluded. Tests cover that isolation
- [x] In-app notifications for mentions, replies, and friend requests. Unread rows with the same target are updated instead of duplicated. Per-conversation mute suppresses mention and reply notifications. Web push, email, and quiet hours are stored as a seam and are not delivered or enforced. A hidden tab can show a local notification; that behavior is in the browser alerts section
- [x] Forum channels, separate from text channels, with create, list, and reply
- [x] Polls in a channel or direct message. One vote per person, and that vote can be changed until the author or a community manager closes the poll. Counts update live
- [x] Bookmarks for a message the caller can read, plus list and unsave. A message in a channel the caller cannot read cannot be saved
- [x] Web UI for those actions in the community, channel, and direct-message shell. Dark theme stays the default. Narrow viewports keep the drawer. Rendered message text still goes through the HTML-escaping markdown renderer

## Milestone 3 — Clients, staff, and mail

The messages section above and this section were written as competing Milestone 3 scopes. Both are in the tree. Mail does not replace attachments, and attachments do not replace mail.

Status: the checked items are implemented and covered by tests that were run, or by a browser pass. The Android app signs in and uses text channels. Voice on a device is not in that app.

- [x] Email verification and password reset. Tokens are hashed. The API enqueues BullMQ jobs. `apps/worker` delivers them. Without `SMTP_URL` the delivery record is the outbox row and no inbox is contacted. An SMTP transport is covered by a local server test in `@7chat/mail`
- [x] Web pages to request a reset, confirm a reset, and open a verification link. The signed-in shell can queue a verification message
- [x] Staff flag on the user, set from `STAFF_EMAILS` at API startup or directly in the database. Clients cannot grant it
- [x] Admin app (`apps/admin`, port 5174): sign in, and for a staff account list recent users and communities and revoke sessions. A normal member gets 403 from the API
- [x] JVM bearer client in `apps/android` with tests for login, current user, logout, an owner-only token file, community list, and text-channel messages
- [x] Android device UI in `apps/android/app` (Kotlin, Jetpack Compose, Material 3). Register, sign in, and a bearer token in encrypted storage. Joined and public communities, create, join, open a text channel, send and read messages. Permission checks stay on the server. Voice, forums, direct messages, and Socket.IO are not in this app. `./gradlew :app:assembleDebug` builds a debug APK when the Android SDK is installed. No emulator system image was installed. This is not a store release

Not in this milestone: TOTP, WebAuthn, profile image upload, moderation actions, malware scanning, and an inbox delivery when `SMTP_URL` is unset.

## Milestone 4 — Voice and video

Status: the token API, web controls, and Compose LiveKit profile below are in the tree. A checked item is what the code does. A real room connection depends on a reachable LiveKit server and is recorded in the pull request, not assumed here.

- [x] Compose profile `realtime` runs a self-hosted LiveKit server. The API mints room tokens. `LIVEKIT_API_SECRET` stays on the server. `.env.example` documents the local URL, key, and secret
- [x] Voice channels: a member with `ViewChannel` can join and leave. Mute, deafen, and a speaking indicator come from the LiveKit room once connected. The client shows LiveKit's reconnecting state and a Reconnect action after the room gives up. Connection quality is LiveKit's own value, or "Not reported" when the room has not sent one
- [x] Direct and group calls use the same token route. A block stops a direct call. A person who is not in the conversation gets no token
- [x] Camera on and off in a voice channel and in a call. Screen share starts and stops, and the sharer is named from the participant identity
- [x] A client capture preset (speech, low, medium, high) is sent as LiveKit capture resolution and simulcast layers. `adaptiveStream` and `dynacast` are off. This is not adaptive bitrate
- [x] A diagnostics panel shows connection state, LiveKit connection quality, the last error, the room name, and the media peer count. It does not invent packet-loss or latency numbers
- [ ] TURN. The LiveKit profile publishes UDP ports for a local network and does not configure a TURN server
- [ ] Stage channels, AFK channels, and push-to-talk

## Milestone 5 — Moderation

Status: the items below are implemented and covered by integration tests that were run, plus a browser pass of a timeout and a staff report. A checked item is what the code does. Keyword matching is a case-insensitive substring list. It is not machine-learning moderation. Reports are a queue. There is no trust-and-safety case system. TOTP is still not implemented, so the staff app does not claim admin MFA.

- [x] Warnings. A member with `ModerateMembers` can warn another member. The warned account can read their warnings at `GET /api/v1/moderation/warnings`
- [x] Timeouts until a timestamp, at most 28 days ahead. A timed-out member cannot send, edit, or post in that community until the timestamp. Direct messages are outside the community timeout. Tests refuse the channel send
- [x] Kicks remove membership and role assignments. The person can rejoin with an invite
- [x] Bans store a reason, remove membership, and block public join and invite join until the ban is lifted. Unban is a separate action
- [x] One appeal per ban. A moderator can accept or deny it. Accept lifts the ban. The person is not put back into the member list automatically
- [x] Slow mode on a text channel: seconds between that author's messages, enforced on the server. Zero turns it off. Forum and voice channels do not use it
- [x] Community keyword list. A matching channel message, thread message, forum post, or forum reply is rejected and the attempt is written to the audit log. The message is not stored
- [x] Reports on a message the caller can read, or on another user. Staff can list the latest 100 and mark one reviewed
- [x] Audit log for the actions above, including a blocked keyword and a blocked rejoin. Members with `ViewAuditLog` can read their community. Staff can read a cross-community list
- [x] The owner cannot be warned, timed out, kicked, or banned by a non-owner. A person cannot take those actions on themselves. Assigning a role checks the same grant rule as creating one: a non-owner cannot hand out a permission they do not hold, including to themselves
- [x] Staff app keeps the user list, community list, and session revoke, and adds the report queue and the audit list. Every staff route still requires the server staff flag
- [x] Web controls for those actions sit in the community UI and are hidden without the permission. Dark stays the default theme. A narrow viewport still uses the drawer
- [x] Zod on the new bodies. Moderation writes and report creation are rate limited per user

## Milestone 6 — Bots and the developer platform

Status: the items below are implemented and covered by integration tests that were run, plus a browser pass of the developer portal. A checked item is what the code does. Bots poll the API for slash commands. 7Chat does not call a URL the bot owner supplies. Incoming webhooks are the other direction: a caller POSTs into a text channel. There is no public bot directory.

- [x] Bot accounts owned by a person. The bot is a user row with `bot: true`, a username, and a display name. Password login is rejected. The address is a non-routable placeholder, and a password reset for it does not send mail
- [x] Bot tokens. 32 random bytes, SHA-256 at rest, shown once, revoked individually. Callers send `Authorization: Bot`. A revoked token is `401`. Listing a bot does not return the raw token
- [x] Install and remove with `ManageCommunity`. The bot joins as a member on the default role. A ban blocks install. A member without `ManageCommunity` gets `403`. The bot cannot join a community on its own
- [x] Installed bots use the same channel permission checks as other members for reads and sends. A private channel stays hidden. An uninstalled bot cannot post. Bots cannot open direct messages, send friend requests, moderate, mint voice tokens, or call the developer, admin, or community-management routes
- [x] Incoming webhooks on text channels, created with `ManageChannels`. The token and execute path are returned once. `POST /api/v1/webhooks/:id/:token` needs no session. A bad or revoked token is `404`. Community keywords reject the post and do not store it. Posts are rate limited per webhook. Webhook messages show the webhook label and cannot be edited. Slow mode and timeouts are not applied to the webhook itself
- [x] Slash commands, up to 25 per bot. A member with `SendMessages` invokes one in a text channel. If two installed bots share the name, the caller passes `botId`. The bot reads pending interactions and answers with a normal message. Unanswered interactions expire after 15 minutes. Direct messages, threads, forums, and voice channels do not run commands
- [x] Developer portal in the web app: create a bot, reveal a token once, register commands, and delete the bot. Community settings install bots and create incoming webhooks. A text channel composer lists commands that start with `/` and sends a matching one as a command. An unknown `/word` is still a normal message
- [x] `@7chat/sdk` methods for those routes. A client with `getBotToken` sends `Authorization: Bot`
- [ ] Outgoing interaction callbacks. Bots poll. Nothing in this milestone POSTs to a URL the caller chooses
- [ ] A gateway stream for bots. `apps/gateway` is still a stub. Bot replies are normal messages on the existing Socket.IO server
- [ ] An install flow with granular scopes. Install grants the default member role only
- [ ] Typed command arguments, autocomplete, and message components. A command takes one optional string
- [ ] Slash commands in direct messages, threads, forums, or voice channels
- [ ] A public bot directory, bot verification, or bot profile image upload

## Web shell

The authenticated shell uses the same routes, session cookie, and API. This pass is the client only. Voice controls, the developer portal, and the moderation screens are unchanged except where a shared shell or composer wraps them. The production shell from Milestone 7 (skip link, offline notice, manifest, and service worker) stays in place.

- [x] The channel list and, from 1280px, the people list can be resized. Widths stay in `localStorage` on this browser.
- [x] From 768px the channel list sits beside the conversation. From 1024px the community rail is its own column. Below 1280px the people list is a drawer, including the widths where it previously had no open control.
- [x] Below 768px, communities and channels share a drawer. The composer adds the keyboard overlap from the visual viewport and the safe area. On a narrow screen or a coarse pointer, Enter inserts a line.
- [x] A text message shows above the composer while the request is in flight. A failed send can be retried. The socket echo and a reconnect refetch remove that row when the saved message is the same payload, so it is not listed twice. A second Enter does not post the same draft twice.
- [x] Each conversation keeps its composer draft, including selected files, in `sessionStorage` until the send starts. Switching direct messages no longer carries the previous draft into the next conversation. Editing uses a separate field.
- [x] Profile fields the API already accepts are labeled and previewed in the form. That pass left avatar and banner as URL fields. The file picker is in the profile images section below.
- [x] Files can be attached from the picker, a paste, or a drop, up to four. The server still checks type and size. Nothing here scans a file.
- [x] Dialogs and the narrow drawers close on Escape, trap focus, and restore it. Deleting a message asks first. The skip link still targets `#main`.

## Milestone 7 — Production hardening

Status: the items below are implemented and covered by tests that were run, plus a browser pass of sign-in, the theme control, a dialog, the offline banner, and an offline reload of the cached shell. A checked item is what the code does. This milestone does not deploy to a live host. Messages are not end-to-end encrypted. Uploaded files stay `not_scanned`.

- [x] API content security policy. It is closed when Swagger is off. When Swagger is on, inline scripts and styles are allowed for that UI. The web nginx policy allows same-origin scripts, blob URLs for LiveKit workers, and inline style attributes for accent colors and the message list. The Vite dev server does not send that policy
- [x] Web responses from nginx send `nosniff`, a referrer policy, frame denial, and a permissions policy that allows camera, microphone, and screen capture on this origin. Hashed files under `/assets/` are cached as immutable. `index.html` is not
- [x] API responses send `Cache-Control: private, no-store`, except health and metrics, which send `no-store`. Login still does not revoke other sessions
- [x] `RATE_LIMIT_REQUIRE_REDIS`. The default is false, which keeps the process-local counter. True returns 503 on limited actions when Redis is down. Presence still falls back to process memory. Health stays 200 when only Redis is down
- [x] `GET /api/v1/metrics` is Prometheus text for this process: dependency gauges, response counts by method and status class, and resident memory. Paths are not labels. The TLS edge returns 404 for that path. Logs are not shipped
- [x] Compose profile `observability` runs Prometheus and Grafana. Grafana loads a provisioned API dashboard. The local admin password defaults to `7chat`. The `turn` profile is still a notice
- [x] `infrastructure/scripts/backup-postgres.sh` writes a custom-format dump and, when `UPLOAD_DIR` is a directory, a tar of those bytes. `restore-postgres.sh` refuses to run without `--yes`. Redis is not the backup. S3 objects are not downloaded
- [x] Skip link, named theme controls, Escape and focus on dialogs and the narrow drawers, an offline status, and reduced motion
- [x] Web app manifest and a service worker that caches the shell. API and socket traffic are not cached. Message text is not cached. The offline copy says messages, sign-in, and voice need a connection. Web push is not implemented. Browser alerts while a tab is open are in the browser alerts section
- [x] `docker-compose.production.yml` publishes 80 and 443, does not publish Postgres or Redis, sets secure cookies, turns Swagger off, and requires Redis for rate limits. `infrastructure/scripts/lab-tls.sh` writes a 30-day localhost certificate. That file is not a deploy

Not in this milestone: TOTP, WebAuthn, CAPTCHA, revoking other sessions on login, a managed database, horizontal scaling, a scheduled offsite backup, a container image scan, log shipping, TURN, and a live deploy.

## Seven Labs ID sign-in

Status: local pilot behind `OIDC_ENABLED`. The default is off, so password login stays the login. This does not change https://chat.seven-labs.com or https://id.seven-labs.com. A checked item is what this tree does.

- [x] Web sign-in can start OpenID Connect authorization code with S256 PKCE. `openid-client` builds the request, exchanges the code, and checks the ID token. The client is public and has no secret
- [x] The 7Chat session is still the httpOnly `7chat_session` cookie. The PKCE verifier is a separate httpOnly cookie on this host. Keycloak's cookie is not read
- [x] An existing user is linked by Keycloak `sub`, or on the first success by verified email. The user id, password hash, staff flag, memberships, and messages stay on that row
- [x] A Seven Labs account with no matching 7Chat user does not get a session. Realm roles are not staff and are not community roles. Bot accounts are rejected
- [x] The password form, the staff app, and the Android password login stay
- [ ] A client on the production identity host. Local registration of client `7chat` is a step in the README, not a deploy

## Profile and community images

Status: implemented and covered by API tests that were run. A checked item is what the code does. These files are not malware-scanned. Older `http(s)` URL values still render.

- [x] `POST` and `DELETE` for the signed-in user's avatar and banner. `POST` and `DELETE` for a community icon and banner require `ManageCommunity`
- [x] The file signature is checked. SVG and HTML are rejected. Bytes are re-encoded to WebP, location metadata is removed, and size variants are stored without enlarging a small source. A GIF keeps its first frame
- [x] Reading the bytes requires a session. A private community image also requires membership. Replacing or removing an image deletes the previous stored file. Local disk is the default. `STORAGE_DRIVER=s3` uses the existing S3 settings
- [x] Profile and community forms use a file picker. The web shell layout from the phone and draft pass is unchanged aside from those fields and image `src` values

## Appearance

Status: the web theme control below is implemented. The choice is stored in this browser. It is not an account setting and it is not an API. A checked item is what the code does.

- [x] Dark, light, AMOLED black, neon, and high contrast. Dark stays the default when nothing is saved. System follows `prefers-color-scheme` and updates if the device changes
- [x] Custom accent. The chosen hue is shifted when the theme surfaces or the button label would fall below 4.5:1. Profile accent color is a different field
- [x] The theme dialog previews the choice. Apply writes it. Cancel leaves the current theme
- [x] Color, spacing, type, radius, shadow, and motion tokens live in `@7chat/ui/tokens.css`. Common transitions use 150–250ms. `prefers-reduced-motion` collapses those durations
- [x] Focus uses the ring token. High contrast uses a 3px ring. Text, borders, and status dots meet the contrast checks in `@7chat/ui`

## Message composer

Status: the controls below are in the message composer. Drafts, paste, drop, and the phone Enter key are unchanged. There is no separate Enter versus Ctrl+Enter setting. A checked item is what the code does. This is not a GIF search. Files are not scanned. Messages are not end-to-end encrypted.

- [x] An emoji picker in the composer. The set is stored with the app. Recent picks stay in this browser
- [x] Mention autocomplete lists people who can read that conversation. A direct or group chat lists its members. A channel, and a thread on a channel, lists members who still have `ViewChannel`. Choosing one inserts `@username`. Enter or Tab inserts the highlighted person while the list is open. Escape closes it. On a narrow screen or a coarse pointer, Enter still inserts a line when the list is closed
- [x] Preview renders the unsent draft with the same markdown renderer as a sent message. `@username` is highlighted. Text inside code stays as written
- [x] Each conversation still keeps its draft, including selected files. Paste and drop still attach files. The send key is still Enter on a wide screen with a fine pointer, and the Send button otherwise

## Quick switcher

Status: the signed-in shell opens one jump list from the keyboard. It reads the same community, channel, and conversation lists the rail and sidebar already use. A checked item is what the code does. It does not search message text. It adds no route, no plugin system, and no third-party key. Files are not scanned. Messages are not end-to-end encrypted.

- [x] Ctrl+K, or ⌘K, opens the list and closes it again. Escape, focus restore, and the Tab trap are the same dialog behavior as the other panels. Arrow keys move the highlight. Enter or a click opens that place
- [x] The list is communities the caller has joined, the channels `GET /api/v1/communities/:id` already returns for those communities, and the caller's direct and group conversations. A private channel the caller cannot view is omitted. A public community the caller has not joined is omitted
- [x] The panel uses the theme tokens and stays within the viewport at desktop width and at 390px

## Browser alerts

Status: the web client below is implemented. A checked item is what the code does. The tab has to stay open. This is the browser Notification API, not web push. No push service, Firebase project, or extra key is used. The service worker does not store message text. Quiet hours stay stored and are not applied.

- [x] The notifications page has the only control that asks for Notification permission. Loading the app does not ask. Turning alerts off in 7Chat leaves the browser permission as the browser stored it
- [x] With that control on and permission granted, a hidden tab shows an alert for a mention and for a direct message from someone else. The alert opens that channel or direct message
- [x] A muted conversation does not alert. Mention rows are still created only when the conversation is not muted. Direct-message alerts read the same mute flag. A profile status of `dnd` stops the alerts. Idle and offline do not
- [x] Replies, friend requests, group messages, and thread replies stay in the product as they were. A thread reply alerts when it is a mention. A plain thread reply does not raise a browser alert
- [x] The service worker still caches only the shell. It does not subscribe to push and does not cache message text

## Phase 2 — Interface modernization

Status: the web client changes below are in the tree. A checked item is what the code does. This pass does not deploy. Folders and collapsed panes stay in this browser. Messages are not end-to-end encrypted. Uploaded files stay `not_scanned`.

- [x] Community folders and rail order are saved in this browser. Drag a community onto a folder or another rail item. A context menu can do the same move. Folders do not change membership or discovery
- [x] A member with `ManageChannels` can drag a channel onto a category, or use the channel context menu. That calls the existing channel update route
- [x] From 768px the channel list can collapse to a strip. From 1280px the people list can collapse the same way. Narrow drawers are unchanged
- [x] The channel sidebar keeps the signed-in user, theme, settings, and sign out at the bottom
- [x] Context menus on a community, folder, channel, member, and message list actions that already exist. Tooltips name icon-only rail controls on hover and focus
- [x] Ctrl+K still opens the jump list. `/` opens search when the caret is not in a field. Alt+, opens user settings. Ctrl+/ lists those shortcuts
- [x] `/settings` groups account, appearance, notifications, accessibility, and voice. Quiet hours use the existing preference routes and stay unapplied. Browser notification permission is still requested only on the notifications page. Voice controls stay on the call bar
- [x] Loading text uses `role="status"`. Failed loads that lacked a retry now offer one. A browser reduced-motion preference joins the existing `prefers-reduced-motion` rule. Theme contrast tokens are unchanged

## Phase 3 — Messaging and social gaps

Status: the items below are in the tree. A checked item is what a request actually does. This is not a deploy. GIF search is not added. Web push, quiet hours, malware scanning, and end-to-end encryption are not claimed.

- [x] Pinned messages. A channel pin requires `ManageCommunity`. A direct message or group member can pin. The list is `GET /api/v1/conversations/:id/pins`. The caller must be able to read the conversation. A private channel stays closed
- [x] Jump to a message. `around` loads a window. Search, bookmarks, notifications, reply previews, and browser alerts open that message
- [x] Mark unread. The read cursor moves to just before the chosen message. The conversation view holds that unread state until Mark read or a new send
- [x] Message context actions for copy, pin, mark unread, and jump to the replied message, beside the actions that already existed
- [x] Forum composer parity for emoji, mention autocomplete, markdown preview, drafts, and typing. Forum posts are still not channel messages and do not take attachments
- [x] Public profile page for fields the schema already stores: display name, bio, pronouns, custom status, accent, avatar, and banner

## Later, not in this milestone

- Meilisearch. Message search is Postgres full-text for now
- Web push (the tab can be closed), notification email, and quiet-hour enforcement. The service worker does not subscribe to push and does not store message text. Alerts while a tab is open and hidden are in the browser alerts section
- Malware scanning. The scan hook records `not_scanned` only
- Android voice, forums, direct messages, live socket updates, and a store release. The device UI signs in and uses text channels. No emulator system image ships with the repo
- Anti-raid scoring
- End-to-end encryption is not claimed. Message text is stored in Postgres in the clear

## Explicitly still out of scope

An Android store release and web push. The debug app covers sign-in and text channels. Voice on a device is not in that app. The shell service worker does not deliver push, does not store message text, and does not store API responses. Browser alerts while a tab is open are a separate, checked item above. TOTP and WebAuthn still return 501. TURN, stage channels, AFK channels, and push-to-talk are not part of the voice work. The keyword list is not a classifier, and the report queue is not a case system. Outgoing bot callbacks, a public bot directory, and typed slash-command options are not part of Milestone 6. Log shipping, a managed database, and a live deploy are not part of Milestone 7. Malware scanning is not implemented.
