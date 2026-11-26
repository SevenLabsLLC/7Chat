import { describe, expect, it, vi } from "vitest";
import { ApiError, SevenChatClient } from "./index";

describe("SevenChatClient", () => {
  it("posts login with cookies and an optional bearer token", async () => {
    const fetchImpl = vi.fn(async () => {
      return new Response(JSON.stringify({ user: { id: "u1" }, sessionToken: "tok", expiresAt: "soon" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const client = new SevenChatClient({
      baseUrl: "http://api.test/",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getSessionToken: () => "native-token",
    });

    await client.login({ identifier: "ada", password: "analytical1" });

    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api.test/api/v1/auth/login");
    expect(init.credentials).toBe("include");
    expect(init.method).toBe("POST");
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe("Bearer native-token");
    expect(headers.get("content-type")).toBe("application/json");
  });

  it("sends a bot token as Authorization: Bot", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ interactions: [] }), { status: 200 }));
    const client = new SevenChatClient({
      baseUrl: "http://api.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getSessionToken: () => "session-token",
      getBotToken: () => "bot-token",
    });
    await client.botInteractions();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api.test/api/v1/bots/@me/interactions");
    expect(new Headers(init.headers).get("authorization")).toBe("Bot bot-token");
  });

  it("uploads an avatar as multipart without a json content type", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "u1" }), { status: 201 }));
    const client = new SevenChatClient({
      baseUrl: "http://api.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const file = new File([new Uint8Array([1, 2, 3])], "face.png", { type: "image/png" });
    await client.uploadAvatar(file);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api.test/api/v1/users/me/avatar");
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);
    expect(new Headers(init.headers).get("content-type")).toBeNull();
  });

  it("raises ApiError on a failed response", async () => {
    const fetchImpl = vi.fn(async () => {
      return new Response(JSON.stringify({ message: "Invalid email/username or password" }), { status: 401 });
    });
    const client = new SevenChatClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(client.me()).rejects.toBeInstanceOf(ApiError);
  });
});
