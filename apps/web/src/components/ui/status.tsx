import type { ReactNode } from "react";
import { errorText } from "@/lib/errors";
import { Button } from "@/components/ui/button";

export function LoadingState({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-sm text-muted">
      {children}
    </p>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

export function ErrorState({
  error,
  fallback,
  onRetry,
}: {
  error: unknown;
  fallback: string;
  onRetry?: () => void;
}) {
  return (
    <div>
      <p role="alert" className="text-sm text-danger">
        {errorText(error, fallback)}
      </p>
      {onRetry ? (
        <Button className="mt-3" type="button" variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
