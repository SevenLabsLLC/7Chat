/**
 * Interfaces for auth factors that are schema-only in Milestone 1.
 * Nothing in the request path calls these yet. Routes return 501.
 */

export interface EmailVerificationSender {
  sendVerification(input: { userId: string; email: string; token: string }): Promise<void>;
}

export interface PasswordResetSender {
  sendReset(input: { userId: string; email: string; token: string }): Promise<void>;
}

export interface TotpProvider {
  generateSecret(userId: string): Promise<{ otpauthUrl: string }>;
  verify(userId: string, code: string): Promise<boolean>;
}

export interface WebAuthnCeremony {
  beginRegistration(userId: string): Promise<{ challenge: string }>;
  finishRegistration(userId: string, response: unknown): Promise<void>;
}
