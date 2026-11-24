import type * as React from "react";
import { ApiError } from "@7chat/sdk";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { api } from "@/lib/api";
import { HomePage } from "@/pages/HomePage";
import { RegisterPage } from "@/pages/RegisterPage";
import { SignInPage } from "@/pages/SignInPage";
import { useSession } from "@/stores/session";

export function App() {
  return (
    <SessionGate>
      <Routes>
        <Route
          path="/"
          element={
            <RequireAuth>
              <HomePage />
            </RequireAuth>
          }
        />
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SessionGate>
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
      <div className="grid min-h-dvh place-items-center text-sm text-muted">
        <p>Opening 7Chat…</p>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="text-lg font-medium">The API did not answer.</p>
          <p className="mt-2 text-sm text-muted">Start the API and refresh. This screen is not a signed-in shell.</p>
        </div>
      </div>
    );
  }

  return children;
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const status = useSession((state) => state.status);
  if (status !== "authenticated") return <Navigate to="/sign-in" replace />;
  return children;
}
