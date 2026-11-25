import type * as React from "react";
import { ApiError } from "@7chat/sdk";
import { passwordResetRequestSchema } from "@7chat/validation";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = passwordResetRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the email");
      return;
    }
    setPending(true);
    try {
      await api.requestPasswordReset(parsed.data);
      setQueued(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The reset message was not queued");
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Reset password"
      subtitle="If that email matches an account, a reset message is queued. A missing account looks the same."
      footer={
        <Link className="font-medium text-accent" to="/sign-in">
          Back to sign in
        </Link>
      }
    >
      {queued ? (
        <p className="text-sm text-muted">
          If an account uses that email, a reset message was queued. Open the link in that message. This page cannot show the link.
        </p>
      ) : (
        <form className="space-y-4" onSubmit={onSubmit}>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
          <Button className="w-full" type="submit" disabled={pending}>
            {pending ? "Queuing" : "Send reset message"}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
