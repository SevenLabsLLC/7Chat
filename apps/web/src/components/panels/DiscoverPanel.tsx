import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";

export function DiscoverPanel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const discover = useQuery({ queryKey: ["discover"], queryFn: () => api.discoverCommunities() });
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function join(id: string) {
    setPendingId(id);
    setError(null);
    try {
      await api.joinCommunity(id);
      await queryClient.invalidateQueries({ queryKey: ["communities"] });
      navigate(`/c/${id}`);
    } catch (caught) {
      setError(errorText(caught, "Could not join that community."));
      setPendingId(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 className="text-2xl font-semibold">Discover</h1>
      <p className="mt-1 text-sm text-muted">Public communities. Private ones stay off this list.</p>
      {discover.isLoading ? <p role="status" className="mt-6 text-sm text-muted">Loading communities…</p> : null}
      {discover.isError ? (
        <p className="mt-6 text-sm text-danger">
          {errorText(discover.error, "Discovery could not be loaded.")}{" "}
          <button type="button" className="underline" onClick={() => void discover.refetch()}>
            Retry
          </button>
        </p>
      ) : null}
      {discover.data?.communities.length === 0 ? <p className="mt-6 text-sm text-muted">No public communities yet.</p> : null}
      {error ? <p className="mt-4 text-sm text-danger">{error}</p> : null}
      <ul className="mt-4 space-y-3">
        {discover.data?.communities.map((community) => (
          <li key={community.id} className="rounded-md border bg-surface px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{community.name}</h2>
                <p className="mt-1 text-sm text-muted">{community.description || "No description."}</p>
                {community.memberCount != null ? (
                  <p className="mt-1 text-xs text-muted">{community.memberCount} members</p>
                ) : null}
              </div>
              <Button type="button" size="sm" disabled={pendingId === community.id} onClick={() => void join(community.id)}>
                {pendingId === community.id ? "Joining…" : "Join"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
