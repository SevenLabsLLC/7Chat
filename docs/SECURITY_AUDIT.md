# Security audit

Threat model: protect passwords and session secrets, and authorize every community and message read or write on the server. This audit does not describe controls that are not in the tree. Messages are not end-to-end encrypted. Uploaded files are not malware-scanned.

Root [SECURITY.md](../SECURITY.md) remains the product security note. This file is the Phase 1 audit.

## Secret scan

The public repository [SevenLabsLLC/7Chat](https://github.com/SevenLabsLLC/7Chat) and local history were searched. Git history was not rewritten.

Checked:

- Tracked files for `.env`, private keys, and common cloud or forge token shapes
- `git log --all` for added `.env` files
- Added lines across 37 commits for private-key headers, `AKIA` keys, GitHub PATs, Slack tokens, Stripe live keys, and quoted secret assignments
- GitHub code search on the default branch for `.env` and those token shapes

Result: **no production secret values were found.** Matches were local defaults and test fixtures: Compose password `7chat`, `DATABASE_URL` examples in specs, empty `LIVEKIT_API_SECRET` in unit tests, and the documented LiveKit development pair in `.env.example`. `.env` itself is gitignored. `.env.example` is tracked and labeled as local defaults.

GitHub secret scanning, push protection, and Dependabot security updates are disabled on the repository. That is an operational gap, not evidence of a committed secret.

Do not print or rotate anything from this scan. There was no exposed production value to rotate.

## Controls that are in the tree

- Argon2id hashes, dummy verify on unknown login, SHA-256 session tokens
- httpOnly `SameSite=Lax` cookie. `Secure` in production when configured
- CORS allowlist. Disallowed `Origin` is 403
- Zod on auth and later write bodies
- Rate limits for auth, messages, uploads, search, voice tokens, moderation, reports, and webhooks
- Server-side community and channel permission checks
- Attachment type, extension, and signature allowlist. Download requires conversation read
- Profile images re-encoded to WebP. SVG and HTML rejected
- Search limited to conversations the caller can read
- Bot tokens hashed. `Authorization: Bot` does not fall through to a session
- Incoming webhook tokens hashed. Execute returns 404 for a bad token
- LiveKit API secret stays on the server
- Helmet, CSP, and production Compose metrics 404 on the TLS edge
- Markdown HTML escaped before tags are added

## Phase 1 findings and fixes

### Private channel events on Socket.IO

HTTP already returned 403 when a member lacked `ViewChannel`. The socket joined every community room and message events were emitted there. A member could receive private-channel payloads they could not fetch over HTTP.

Fix: emit conversation events to user rooms of people who can read that conversation. Covered by `apps/api/test/phase1.integration.spec.ts`.

### Membership changes left sockets in the community room

Leave, kick, and ban removed the database membership. The live socket stayed in `community:{id}`. After the fanout change, channel messages no longer use that room. Presence still does. Those actions now leave the community room. The kick case is covered by the Phase 1 test.

### Revoked sessions stayed connected

Logout, password reset, and staff revoke updated `revokedAt`. Open sockets were not closed.

Fix: disconnect matching sockets immediately. The 30-second pulse also drops a socket whose session no longer resolves.

### Token reuse races

Verification and reset confirmed a row, then marked it used. Confirm now updates only when `usedAt` is null.

Invite join now claims `maxUses` in the same transaction as the membership insert.

## Still not in place

- TOTP, WebAuthn, CAPTCHA, account lockout beyond the auth rate limit
- Email verification does not block sign-in
- Login does not revoke other sessions
- CSRF token. The cookie control is `SameSite=Lax`
- Redis rate limits fail open unless `RATE_LIMIT_REQUIRE_REDIS=true`
- `GET /api/v1/metrics` is unauthenticated on the API process. The production Compose edge returns 404
- Default Grafana password `7chat` is a local observability default
- Webhook secrets travel in the URL path
- Incoming webhooks skip the author's slow mode and community timeout
- Audit log covers moderation actions, not login or message deletes
- Malware scanning, web push, TURN, E2E encryption
- Staff admin has no second factor

## Reporting

There is no public disclosure program yet. Keep reports inside Seven Labs until one exists.
