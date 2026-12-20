# Feature parity

This list compares 7Chat with common community-chat features. It is a status of this repository, not a claim that 7Chat is another product. Status values:

- **Not implemented** — no working path in the tree
- **Partially implemented** — a path exists, with a documented gap
- **Implemented** — the code does the thing
- **Tested** — implemented and covered by a test that was run in this Phase 1 pass, or by an earlier milestone test that still passes
- **Production ready** — would require a live deploy, operations, and the remaining security gaps closed. Nothing in this list is marked Production ready
- **Blocked** — cannot be finished until a named dependency exists

Compiling is not Production ready. This branch was not deployed.

## Accounts and sessions

| Feature | Status | Notes |
| --- | --- | --- |
| Register, login, logout, current user | Tested | `apps/api/test/auth.integration.spec.ts` |
| Argon2id password hashes | Tested | Unit test checks `$argon2id$` |
| httpOnly cookie session | Tested | Cookie flags covered |
| Bearer token for the same session | Tested | Android and API tests |
| Email verification | Tested | Token confirm is single-use after Phase 1 |
| Password reset | Tested | Revokes sessions and, after Phase 1, sockets |
| Optional OpenID Connect sign-in | Implemented | Off unless `OIDC_ENABLED=true`. Local Keycloak is not a production identity host |
| TOTP | Not implemented | Routes return 501 |
| WebAuthn | Not implemented | Routes return 501 |
| Session list / revoke other sessions on login | Not implemented | Login issues a new row and leaves old rows |

## Communities and channels

| Feature | Status | Notes |
| --- | --- | --- |
| Create community, public or private | Tested | Milestone 2 |
| Invites, including max uses | Tested | Phase 1 claims the last use in one transaction |
| Categories, text, forum, voice channel types | Tested | Voice media still needs LiveKit |
| Roles, overrides, owner bypass | Tested | Server-side bits |
| Private channels | Tested | HTTP isolation existed. Phase 1 closed the Socket.IO leak |
| Server folders / community grouping | Implemented | Saved in this browser. Phase 2 unit tests cover the layout helpers. Not an account setting |
| Discovery of public communities | Implemented | List of public communities, not a storefront |

## Messaging

| Feature | Status | Notes |
| --- | --- | --- |
| Send, edit, delete, reply, pagination | Tested | Milestone 2 |
| Direct messages and groups | Tested | Block stops a DM |
| Attachments | Tested | Type and size checks. `scanStatus` is `not_scanned` |
| Reactions, threads, polls, bookmarks | Tested | Milestone 3 |
| Forum posts | Tested | Separate from text channels |
| Postgres message search | Tested | Isolation tests exist. Meilisearch is not running |
| Markdown render with HTML escape | Tested | `@7chat/ui` |
| Typing indicators | Implemented | Socket.IO. Not a dedicated Phase 1 test |
| Unread / read state | Tested | Channel and conversation counts |
| Message search UI | Implemented | Web shell. Browser E2E is skipped |

## Presence and realtime

| Feature | Status | Notes |
| --- | --- | --- |
| Authenticated Socket.IO | Tested | Anonymous handshake rejected |
| Presence | Tested | Redis, with process-local fallback |
| Private-channel live events | Tested | Phase 1 |
| Socket drop on logout / reset / staff revoke | Tested | Phase 1 |
| Separate gateway process | Not implemented | `apps/gateway` exits |
| Android live sockets | Not implemented | |

## Voice and video

| Feature | Status | Notes |
| --- | --- | --- |
| LiveKit room tokens | Tested | Secret stays on the server |
| Web join, mute, deafen, camera, screen share | Implemented | Needs a reachable LiveKit. This pass did not open a room |
| Direct and group calls | Tested | Token route checks membership and blocks |
| TURN | Not implemented | Compose `turn` profile prints a notice |
| Stage, AFK, push-to-talk | Not implemented | |
| Android voice | Not implemented | |

## Moderation and safety

| Feature | Status | Notes |
| --- | --- | --- |
| Warn, timeout, kick, ban, unban, one appeal | Tested | Milestone 5 |
| Slow mode and keyword list | Tested | Substring list, not a classifier |
| Reports and audit log | Tested | Queue, not a case system |
| Staff admin | Tested | Staff flag. No admin MFA |
| Malware scanning | Not implemented | Do not claim a file was scanned |
| Anti-raid scoring | Not implemented | |
| Trust-and-safety case system | Not implemented | |

## Notifications

| Feature | Status | Notes |
| --- | --- | --- |
| In-app notifications | Tested | Mentions, replies, friend requests |
| Browser alerts while a tab is hidden | Tested | Web unit tests. Not web push |
| Web push | Not implemented | Service worker does not subscribe |
| Notification email | Not implemented | Preference fields unused |
| Quiet hours | Not implemented | Stored, not applied |

## Bots and integrations

| Feature | Status | Notes |
| --- | --- | --- |
| Bot accounts and tokens | Tested | Milestone 6 |
| Incoming webhooks | Tested | Token in the path |
| Slash commands (poll) | Tested | One optional string |
| Developer portal | Implemented | Web app |
| Outgoing callbacks | Not implemented | API does not call a bot URL |
| Public bot directory | Not implemented | |
| Typed command options | Not implemented | |

## Clients and platform

| Feature | Status | Notes |
| --- | --- | --- |
| Web app | Tested | Unit tests. Playwright skipped |
| Staff admin app | Implemented | No dedicated `pnpm test` script |
| Android text app | Partially implemented | JVM tests exist. Not run in this `pnpm test`. No store release |
| Desktop apps | Not implemented | Left for a later phase |
| PWA shell cache | Tested | Does not cache API or message text |
| Themes and accessibility shell | Tested | Web and UI unit tests |
| Collapsible channel and people lists | Implemented | Desktop collapse. Narrow drawers unchanged |
| User settings screen | Implemented | Groups preferences that already exist. Quiet hours stay unapplied |
| Context menus, tooltips, extra shortcuts | Implemented | Actions that already existed. Ctrl+K unchanged |
| Payments | Not implemented | Left for a later phase |
| End-to-end encryption | Not implemented | Do not claim it |

## Production

| Feature | Status | Notes |
| --- | --- | --- |
| Security headers, metrics, backups, production Compose | Tested | Milestone 7 tests. Not a live deploy |
| Horizontal scaling | Not implemented | One API process holds sockets |
| Managed database / offsite backup schedule | Not implemented | |
| Live host change | Blocked | This phase must not deploy or touch the live host |
