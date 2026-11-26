NestJS modular monolith: accounts, profiles, friends, communities, text messages, attachments, search, notifications, forums, polls, bookmarks, LiveKit room tokens, Socket.IO, email verification, password reset, and staff routes.

See the repository `API.md`. TOTP and WebAuthn return 501. Profile and community images upload to the same storage as message attachments and are not malware-scanned. Mail is queued for `apps/worker`. Attachment `scanStatus` stays `not_scanned`.
