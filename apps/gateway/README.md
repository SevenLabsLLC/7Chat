# @7chat/gateway

Stub. Milestone 2 serves Socket.IO from the NestJS API (`apps/api`) so session cookies, permission checks, and message writes stay in one process. This package does not open a socket server. It remains the place a later fanout process can move to if the API should stop holding websocket connections.
