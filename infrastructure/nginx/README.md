# NGINX

`nginx.conf` is a stub reverse proxy: `/api` to the API, everything else to the web app. It is not started by the default Compose file.

The web container uses `infrastructure/docker/web.nginx.conf`, which serves the built UI and proxies `/api` so browser cookies stay on one origin.
