# @7chat/api

NestJS modular monolith: accounts, profiles, friends, communities, text messages, attachments, search, notifications, forums, polls, bookmarks, LiveKit room tokens, and Socket.IO.

See the repository `API.md`. Email verification, password reset, TOTP, WebAuthn, and profile media upload return 501. Prisma models for the auth factors are storage only. Attachment `scanStatus` stays `not_scanned`.
