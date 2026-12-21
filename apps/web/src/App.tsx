import type * as React from "react";
import { ApiError } from "@7chat/sdk";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { OfflineNotice, SkipLink } from "@/components/a11y/Chrome";
import { api } from "@/lib/api";
import { ForgotPasswordPage } from "@/pages/ForgotPasswordPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { ResetPasswordPage } from "@/pages/ResetPasswordPage";
import { SignInPage } from "@/pages/SignInPage";
import { VerifyEmailPage } from "@/pages/VerifyEmailPage";
import { Workspace } from "@/pages/Workspace";
import { useSession } from "@/stores/session";

export function App() {
  return (
    <>
      <SkipLink />
      <OfflineNotice />
      <SessionGate>
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot" element={<ForgotPasswordPage />} />
        <Route path="/reset" element={<ResetPasswordPage />} />
        <Route path="/verify" element={<VerifyEmailPage />} />
        <Route path="/" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/discover" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/search" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/notifications" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/bookmarks" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/u/:username" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/settings" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/developers" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/invite/:code" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/dm/:conversationId" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/c/:communityId" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/c/:communityId/settings" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/c/:communityId/moderation" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/c/:communityId/audit" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/c/:communityId/channels/:channelId" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </SessionGate>
    </>
  );
}

function SessionGate({ children }: { children: React.ReactNode }) {
  const setUser = useSession((state) => state.setUser);
  const query = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api.me();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return { user: null };
        throw error;
      }
    },
  });

  useEffect(() => {
    if (query.isSuccess) setUser(query.data.user);
  }, [query.isSuccess, query.data, setUser]);

  if (query.isLoading) {
    return (
      <main id="main" tabIndex={-1} className="grid min-h-dvh place-items-center text-sm text-muted outline-none">
        <p role="status">Opening 7Chat…</p>
      </main>
    );
  }

  if (query.isError) {
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    return (
      <main id="main" tabIndex={-1} className="grid min-h-dvh place-items-center px-6 text-center outline-none">
        <div>
          <p className="text-lg font-medium">{offline ? "You are offline." : "The API did not answer."}</p>
          <p className="mt-2 text-sm text-muted">
            {offline
              ? "The cached shell can open. Messages, sign-in, and voice need a connection. This screen is not a signed-in shell."
              : "Start the API and refresh. This screen is not a signed-in shell."}
          </p>
        </div>
      </main>
    );
  }

  return children;
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const status = useSession((state) => state.status);
  if (status === "unknown") {
    return (
      <main id="main" tabIndex={-1} className="grid min-h-dvh place-items-center text-sm text-muted outline-none">
        <p role="status">Opening 7Chat…</p>
      </main>
    );
  }
  if (status !== "authenticated") return <Navigate to="/sign-in" replace />;
  return children;
}
