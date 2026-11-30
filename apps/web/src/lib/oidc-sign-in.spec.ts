import { describe, expect, it } from "vitest";
import { oidcSignInMessage } from "./oidc-sign-in";

describe("oidcSignInMessage", () => {
  it("explains a missing 7Chat account and hides an empty code", () => {
    expect(oidcSignInMessage(null)).toBeNull();
    expect(oidcSignInMessage("not_linked")).toMatch(/Register with the same email/);
    expect(oidcSignInMessage("nope")).toMatch(/could not be completed/);
  });
});
