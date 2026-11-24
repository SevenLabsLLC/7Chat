import type { ApiErrorBody, AuthSession, PublicUser } from "@7chat/types";
import type { LoginInput, RegisterInput } from "@7chat/validation";

export interface SevenChatClientOptions {
  /** Origin of the API, without a trailing path. Empty uses same-origin relative URLs. */
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  /** Native clients pass a bearer token. Web leaves this unset and relies on the session cookie. */
  getSessionToken?: () => string | null | undefined;
}

export class ApiError extends Error {
  readonly status: number;
  readonly issues?: ApiErrorBody["issues"];

  constructor(status: number, message: string, issues?: ApiErrorBody["issues"]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.issues = issues;
  }
}

export class SevenChatClient {
  constructor(private readonly options: SevenChatClientOptions = {}) {}

  register(input: RegisterInput): Promise<AuthSession> {
    return this.request<AuthSession>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  login(input: LoginInput): Promise<AuthSession> {
    return this.request<AuthSession>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  logout(): Promise<{ ok: true }> {
    return this.request<{ ok: true }>("/api/v1/auth/logout", { method: "POST" });
  }

  me(): Promise<{ user: PublicUser }> {
    return this.request<{ user: PublicUser }>("/api/v1/auth/me");
  }

  private resolve(path: string): string {
    const base = this.options.baseUrl?.replace(/\/$/, "") ?? "";
    if (!base) return path;
    return `${base}${path}`;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    const token = this.options.getSessionToken?.();
    if (token) headers.set("authorization", `Bearer ${token}`);

    const response = await (this.options.fetchImpl ?? fetch)(this.resolve(path), {
      ...init,
      headers,
      credentials: "include",
    });

    const text = await response.text();
    const data = text ? (JSON.parse(text) as ApiErrorBody & T) : null;
    if (!response.ok) {
      const message = readableMessage(data) ?? response.statusText;
      throw new ApiError(response.status, message, data?.issues);
    }
    return data as T;
  }
}

function readableMessage(data: ApiErrorBody | null): string | undefined {
  if (!data) return undefined;
  if (Array.isArray(data.message)) return data.message.join(", ");
  if (typeof data.message === "string") return data.message;
  return undefined;
}
