import { ApiError } from "@7chat/sdk";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { api } from "@/lib/api";
import { useSession } from "@/stores/session";

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const queryClient = useQueryClient();
  const setUser = useSession((state) => state.setUser);
  const [message, setMessage] = useState(token ? "Checking that link…" : "This page needs the token from the verification message.");
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void api
      .confirmEmailVerification({ token })
      .then(async () => {
        if (cancelled) return;
        setOk(true);
        setMessage("Email verified.");
        try {
          const me = await api.me();
          setUser(me.user);
          queryClient.setQueryData(["me"], me);
        } catch {
          setUser(null);
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setOk(false);
        setMessage(error instanceof ApiError ? error.message : "That link could not be used.");
      });
    return () => {
      cancelled = true;
    };
  }, [queryClient, setUser, token]);

  return (
    <AuthLayout
      title="Verify email"
      subtitle="The link works once."
      footer={
        <Link className="font-medium text-accent" to={ok ? "/" : "/sign-in"}>
          {ok ? "Continue" : "Sign in"}
        </Link>
      }
    >
      <p className={`text-sm ${ok || !token ? "text-muted" : "text-danger"}`}>{message}</p>
    </AuthLayout>
  );
}
