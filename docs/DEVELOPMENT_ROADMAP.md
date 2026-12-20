# Development roadmap

This roadmap is the overhaul plan after the Phase 1 audit. It does not replace [ROADMAP.md](../ROADMAP.md), which records what the milestones already shipped.

Do not deploy from this plan without a separate approval. Do not rewrite working account, community, message, permission, upload, or settings systems.

## Phase 1 — Audit and stabilization

Status: this branch.

- Inspect the repository and record a real baseline
- Write the audit documents from the code
- Fix critical security issues, broken behavior, and foundational bugs
- Keep existing data and routes

Phase 1 on this branch:

- Private-channel Socket.IO events no longer go to the whole community
- Logout, password reset, and staff revoke disconnect live sockets
- Leave, kick, and ban drop the community presence room
- Verification and reset tokens are claimed once
- Invite max uses are claimed with the membership write

## Phase 2 — Intentionally not started

Left for later:

- Large UI overhaul
- Server folders
- Voice quality work and TURN
- Desktop apps
- Payments
- Broader Discord-parity features that are not Phase 1 security or broken behavior

## Later product gaps already named in the tree

These stay unimplemented until a later phase picks them up:

- TOTP and WebAuthn
- Malware scanning
- Web push, notification email, quiet-hour enforcement
- Android voice, forums, direct messages, live sockets, store release
- Separate gateway process
- Outgoing bot callbacks, public bot directory, typed slash-command options
- Meilisearch
- Horizontal scaling, managed database, scheduled offsite backup, log shipping
- End-to-end encryption is not a current claim and is not added by this phase

## Verification rule

A phase item is done only when the command that covers it was run and the result is recorded. Playwright stays out of the definition of done until browsers are installed and the skipped spec is replaced with a run that happened.
