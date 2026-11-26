# Monitoring

`docker compose --profile observability up` starts Prometheus `v2.55.1` and Grafana `11.4.0`.

Prometheus scrapes `http://api:3001/api/v1/metrics` using `prometheus.yml`. That route is process-local text: database and Redis gauges, HTTP counts by method and status class, and resident memory. It does not include request paths.

Grafana is published on port 3000. The local user is `admin`. The password is `GRAFANA_ADMIN_PASSWORD`, default `7chat`. Sign-up and anonymous access are off. The API dashboard is provisioned from `grafana/dashboards/7chat.json`.

Logs stay on the process stdout. Nothing in this profile ships them or sends an alert. The TURN profile is separate and is still a notice.
