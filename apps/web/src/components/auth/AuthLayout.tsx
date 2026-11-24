import type * as React from "react";
import { Link } from "react-router-dom";
import { Mark } from "@/components/brand/Mark";
import { Button } from "@/components/ui/button";
import { useSession } from "@/stores/session";

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const theme = useSession((state) => state.theme);
  const toggleTheme = useSession((state) => state.toggleTheme);

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.15fr_0.85fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-surface px-12 py-10 lg:flex">
        <div className="absolute inset-0 opacity-40" aria-hidden="true">
          <div className="absolute -left-16 top-24 h-56 w-56 rounded-full bg-accent/20 blur-3xl" />
          <div className="absolute bottom-10 right-0 h-40 w-72 bg-accent/10 blur-3xl" />
        </div>
        <Link to="/" className="relative flex items-center gap-3 text-accent">
          <Mark className="h-10 w-10" />
          <span className="text-lg font-semibold tracking-tight text-foreground">7Chat</span>
        </Link>
        <div className="relative max-w-md">
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-accent">Seven Labs</p>
          <h1 className="mt-4 text-5xl font-semibold leading-tight">A room with a door, not a stage.</h1>
          <p className="mt-4 text-base text-muted">
            7Chat is Seven Labs&apos; communications platform. This milestone signs you in and opens the shell.
            Messages are not here yet.
          </p>
        </div>
        <p className="relative text-sm text-muted">Ink and brass. Built for the long run.</p>
      </section>
      <section className="flex flex-col px-5 py-6 sm:px-8">
        <div className="flex items-center justify-between lg:justify-end">
          <Link to="/" className="flex items-center gap-2 text-accent lg:hidden">
            <Mark className="h-8 w-8" />
            <span className="font-semibold text-foreground">7Chat</span>
          </Link>
          <Button type="button" variant="ghost" size="sm" onClick={toggleTheme}>
            {theme === "dark" ? "Light" : "Dark"}
          </Button>
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h2 className="text-3xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-2 text-sm text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <div className="mt-6 text-sm text-muted">{footer}</div>
        </div>
      </section>
    </div>
  );
}
