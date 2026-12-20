# Development roadmap

This roadmap is the overhaul plan after the Phase 1 audit. It does not replace [ROADMAP.md](../ROADMAP.md), which records what the milestones already shipped.

Do not deploy from this plan without a separate approval. Do not rewrite working account, community, message, permission, upload, or settings systems.

## Phase 1 — Audit and stabilization

Status: merged on `main` in pull request 17.

- Inspect the repository and record a real baseline
- Write the audit documents from the code
- Fix critical security issues, broken behavior, and foundational bugs
- Keep existing data and routes

Phase 1:

- Private-channel Socket.IO events no longer go to the whole community
- Logout, password reset, and staff revoke disconnect live sockets
- Leave, kick, and ban drop the community presence room
- Verification and reset tokens are claimed once
- Invite max uses are claimed with the membership write

## Phase 2 — Interface modernization

Status: this branch. Client only, except that the settings page writes quiet hours through the existing preference routes.

Already present, and left in place:

- Community rail, channel sidebar, member list, friends, and direct messages
- Public-community discovery at `/discover`
- Resizable channel and people panes, and drawers below the desktop breakpoints
- Themes, accent, skip link, dialog focus, and `prefers-reduced-motion`
- Ctrl+K quick switcher
- Profile, notifications, and community settings as separate pages

Changed on this branch:

- Browser-only community folders and rail order, with drag-and-drop and a context menu
- Channel drag onto a category when the member has `ManageChannels`
- Collapsible channel list and people list on the desktop layout
- Persistent user controls at the bottom of the channel sidebar
- Context menus and rail tooltips for actions that already existed
- Shortcuts `/`, Alt+,, and Ctrl+/ beside the existing Ctrl+K
- `/settings` for account, appearance, notifications, accessibility, and a voice note
- Loading, empty, and error copy, plus a browser reduced-motion preference

Left for later:

- Account-synced folders
- Channel position reorder on the server
- Voice quality work and TURN
- Desktop apps
- Payments
- Broader parity features that are not this interface pass

## Phase 3 — Messaging and social gaps

Status: this branch. Existing message, friend, search, and notification routes stay. No new vendor.

- Pinned messages, with server permission checks
- Jump to a message from search, bookmarks, notifications, replies, and alerts
- Mark unread
- Extra message context actions
- Forum composer emoji, mentions, preview, drafts, and typing
- Public profile page for stored profile fields

Left for later:

- GIF search without a first-party catalog
- Web push, notification email, quiet-hour enforcement
- Malware scanning
- End-to-end encryption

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
