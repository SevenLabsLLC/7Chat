import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "./index";

const valid = {
  email: "Ada@Example.com",
  username: "Ada_Lovelace",
  password: "analytical1",
  displayName: "Ada",
};

describe("registerSchema", () => {
  it("accepts a valid registration and normalizes identity fields", () => {
    const parsed = registerSchema.parse(valid);
    expect(parsed.email).toBe("ada@example.com");
    expect(parsed.username).toBe("ada_lovelace");
    expect(parsed.displayName).toBe("Ada");
  });

  it("rejects weak identity and password input", () => {
    const result = registerSchema.safeParse({
      email: "not-an-email",
      username: "1bad",
      password: "short",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.issues.map((issue) => issue.path[0]);
      expect(fields).toEqual(expect.arrayContaining(["email", "username", "password"]));
    }
  });

  it("rejects passwords without a letter and a number", () => {
    const result = registerSchema.safeParse({ ...valid, password: "longpassword" });
    expect(result.success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("requires an identifier and a password", () => {
    expect(loginSchema.safeParse({ identifier: "ada", password: "analytical1" }).success).toBe(true);
    expect(loginSchema.safeParse({ identifier: "  ", password: "x" }).success).toBe(false);
  });
});
