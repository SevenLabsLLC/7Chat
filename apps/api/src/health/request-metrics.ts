const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

export interface MetricSnapshot {
  database: boolean;
  redis: boolean;
  residentBytes: number;
}

/**
 * Process-local Prometheus text. Labels are method and status class only.
 * Request paths are omitted so ids and tokens cannot land in a scrape.
 */
export class RequestMetrics {
  private readonly requests = new Map<string, number>();

  record(method: string, status: number): void {
    const verb = METHODS.has(method) ? method : "OTHER";
    const statusClass = status >= 100 && status <= 599 ? `${Math.floor(status / 100)}xx` : "other";
    const key = `${verb} ${statusClass}`;
    this.requests.set(key, (this.requests.get(key) ?? 0) + 1);
  }

  render(snapshot: MetricSnapshot): string {
    const lines = [
      "# HELP 7chat_dependency_up 1 when the check succeeded, 0 when it did not.",
      "# TYPE 7chat_dependency_up gauge",
      `7chat_dependency_up{dependency="database"} ${snapshot.database ? 1 : 0}`,
      `7chat_dependency_up{dependency="redis"} ${snapshot.redis ? 1 : 0}`,
      "# HELP 7chat_http_requests_total Responses by method and status class. Paths are not recorded.",
      "# TYPE 7chat_http_requests_total counter",
    ];
    const keys = [...this.requests.keys()].sort();
    for (const key of keys) {
      const [method, statusClass] = key.split(" ");
      lines.push(
        `7chat_http_requests_total{method="${method}",status_class="${statusClass}"} ${this.requests.get(key)}`,
      );
    }
    lines.push(
      "# HELP 7chat_process_resident_bytes Resident set size of this API process.",
      "# TYPE 7chat_process_resident_bytes gauge",
      `7chat_process_resident_bytes ${Math.max(0, Math.floor(snapshot.residentBytes))}`,
      "",
    );
    return lines.join("\n");
  }
}
