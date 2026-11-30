import type * as React from "react";
import { ApiError } from "@7chat/sdk";
import { loginSchema } from "@7chat/validation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { oidcSignInMessage } from "@/lib/oidc-sign-in";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";

export function SignInPage() {
  const status = useSession((state) => state.status);
  const setUser = useSession((state) => state.setUser);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [params] = useSearchParams();
  const oidcMessage = oidcSignInMessage(params.get("oidc"));
  const oidc = useQuery({
    queryKey: ["oidc-enabled"],
    queryFn: () => api.oidcStatus(),
    retry: false,
  });

  if (status === "authenticated") return <Navigate to="/" replace />;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    setPending(true);
    try {
      const session = await api.login(parsed.data);
      setUser(session.user);
      queryClient.setQueryData(["me"], { user: session.user });
      navigate("/");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not sign in");
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Use the email or username on your 7Chat account."
      footer={
        <>
          New here?{" "}
          <Link className="font-medium text-accent" to="/register">
            Create an account
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        {oidc.data?.enabled ? (
          <div className="space-y-4">
            <a className={cn(buttonVariants({ variant: "secondary" }), "w-full")} href="/api/v1/auth/oidc/start">
              Sign in with Seven Labs ID
            </a>
            <p className="text-sm text-muted">
              Use the Seven Labs account whose verified email matches a 7Chat account. Communities and staff stay on
              that account. The password form below still signs in.
            </p>
          </div>
        ) : null}
        {oidcMessage ? (
          <p className="text-sm text-danger" role="alert">
            {oidcMessage}
          </p>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="identifier">Email or username</Label>
          <Input
            id="identifier"
            autoComplete="username"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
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
        <p className="text-sm">
          <Link className="font-medium text-accent" to="/forgot">
            Forgot password
          </Link>
        </p>
        <Button className="w-full" type="submit" disabled={pending || status === "unknown"}>
          {pending ? "Signing in" : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  );
}
