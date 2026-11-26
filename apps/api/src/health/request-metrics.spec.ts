import { describe, expect, it } from "vitest";
import { RequestMetrics } from "./request-metrics";

describe("RequestMetrics", () => {
  it("counts status classes and omits paths", () => {
    const metrics = new RequestMetrics();
    metrics.record("GET", 200);
    metrics.record("GET", 204);
    metrics.record("POST", 503);
    metrics.record("TRACE", 200);
    const body = metrics.render({ database: true, redis: false, residentBytes: 42.8 });
    expect(body).toContain('7chat_dependency_up{dependency="database"} 1');
    expect(body).toContain('7chat_dependency_up{dependency="redis"} 0');
    expect(body).toContain('7chat_http_requests_total{method="GET",status_class="2xx"} 2');
    expect(body).toContain('7chat_http_requests_total{method="POST",status_class="5xx"} 1');
    expect(body).toContain('7chat_http_requests_total{method="OTHER",status_class="2xx"} 1');
    expect(body).toContain("7chat_process_resident_bytes 42");
    expect(body).not.toContain("/api/");
    expect(body).not.toContain("postgresql://");
  });
});
