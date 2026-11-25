import type * as React from "react";
import { ApiError } from "@7chat/sdk";
import { passwordResetConfirmSchema } from "@7chat/validation";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = passwordResetConfirmSchema.safeParse({ token, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the password");
      return;
    }
    setPending(true);
    try {
      await api.confirmPasswordReset(parsed.data);
      setDone(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The password was not changed");
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="This signs every existing session out."
      footer={
        <Link className="font-medium text-accent" to="/sign-in">
          Sign in
        </Link>
      }
    >
      {!token ? (
        <p className="text-sm text-danger">This page needs the token from the reset message.</p>
      ) : done ? (
        <p className="text-sm text-muted">Password updated. Sign in with the new one.</p>
      ) : (
        <form className="space-y-4" onSubmit={onSubmit}>
          <div className="space-y-2">
            <Label htmlFor="password">New password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
          <Button className="w-full" type="submit" disabled={pending}>
            {pending ? "Saving" : "Update password"}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
