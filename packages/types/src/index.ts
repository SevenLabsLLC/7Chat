export interface PublicUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  emailVerified: boolean;
  createdAt: string;
}

/** Web clients keep the session in an httpOnly cookie and may ignore sessionToken. Native clients store sessionToken. */
export interface AuthSession {
  user: PublicUser;
  sessionToken: string;
  expiresAt: string;
}

export interface HealthReport {
  status: "ok" | "degraded";
  checks: {
    database: "up" | "down";
    redis: "up" | "down";
  };
}

export const serviceStates = ["scaffold", "ok", "degraded"] as const;
export type ServiceState = (typeof serviceStates)[number];

export interface ServiceStatus {
  service: string;
  state: ServiceState;
  detail: string;
}

export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  issues?: Array<{ path: Array<string | number>; message: string }>;
}
