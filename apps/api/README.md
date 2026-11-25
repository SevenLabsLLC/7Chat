NestJS modular monolith: accounts, profiles, friends, communities, text messages, attachments, search, notifications, forums, polls, bookmarks, LiveKit room tokens, Socket.IO, email verification, password reset, and staff routes.

See the repository `API.md`. TOTP, WebAuthn, and profile media upload return 501. Mail is queued for `apps/worker`. Attachment `scanStatus` stays `not_scanned`.
