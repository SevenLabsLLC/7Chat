# LiveKit

`docker compose --profile realtime up` starts a self-hosted LiveKit server from `livekit/livekit-server`. The config is `infrastructure/livekit/livekit.yaml`.

The API mints room tokens with `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`. The browser receives `LIVEKIT_URL` and the token. The secret stays on the API.

The key pair in the yaml file and in `.env.example` is a local default, `devkey` / `local-dev-livekit-secret-change-me`. It is in the same class as the Compose Postgres password. The secret is long enough for LiveKit 1.13. Replace it before any shared deployment.

The Compose service uses host networking and `rtc.node_ip: 127.0.0.1`, so a browser on that machine connects to `ws://127.0.0.1:7880`. `rtc.enable_loopback_candidate` is on so that browser can finish ICE against the loopback address. TURN is not part of this profile. A browser on another network may fail to connect even when the token is valid.

```bash
docker compose --profile realtime up livekit
```

Ports on the host: `7880` (signal), `7881` (TCP fallback), and UDP `50000-50020`.
