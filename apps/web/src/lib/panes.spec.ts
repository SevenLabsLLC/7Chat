import { describe, expect, it } from "vitest";
import { clampPane } from "@/lib/panes";

describe("pane widths", () => {
  it("clamps to the allowed range", () => {
    expect(clampPane(10, 200, 420, 256)).toBe(200);
    expect(clampPane(900, 200, 420, 256)).toBe(420);
    expect(clampPane(Number.NaN, 200, 420, 256)).toBe(256);
    expect(clampPane(280.4, 200, 420, 256)).toBe(280);
  });
});
