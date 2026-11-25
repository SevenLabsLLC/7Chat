/**
 * Interfaces for auth factors that are still unused.
 * Email verification and password reset are implemented in the mail queue.
 * TOTP and WebAuthn routes still return 501.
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
