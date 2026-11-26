# NGINX

`nginx.conf` is the TLS edge for `docker-compose.production.yml`. Port 80 redirects to 443. `/api/v1/metrics` is 404 on this edge. `/api` and `/socket.io` proxy to the API container. Everything else proxies to the web container. Page responses include `infrastructure/docker/security-headers.inc` and `Strict-Transport-Security`.

The default Compose file does not start this process. The web image uses `infrastructure/docker/web.nginx.conf`, which serves the built UI, proxies `/api`, gzips text responses, and sends the same page headers without HSTS (that file is served over the compose HTTP port).

`infrastructure/scripts/lab-tls.sh` writes a 30-day `CN=localhost` certificate into `infrastructure/nginx/certs/`. Those files are gitignored. They are not a certificate for a public host.
