import { describe, expect, it } from "vitest";
import { minutesToTime, timeToMinutes } from "@/lib/shell-prefs";

describe("quiet hours fields", () => {
  it("round-trips minutes from midnight", () => {
    expect(minutesToTime(0)).toBe("00:00");
    expect(minutesToTime(90)).toBe("01:30");
    expect(minutesToTime(24 * 60)).toBe("24:00");
    expect(timeToMinutes("01:30")).toBe(90);
    expect(timeToMinutes("24:00")).toBe(1440);
    expect(timeToMinutes("25:00")).toBeNull();
    expect(timeToMinutes("")).toBeNull();
  });
});
