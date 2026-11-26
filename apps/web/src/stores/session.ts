import type { PublicUser } from "@7chat/types";
import type { ThemePreference } from "@7chat/ui";
import { create } from "zustand";
import { applyAppearance, readAppearance } from "@/lib/appearance";

export type AuthStatus = "unknown" | "anonymous" | "authenticated";
export type { ThemePreference };

interface SessionState {
  status: AuthStatus;
  user: PublicUser | null;
  theme: ThemePreference;
  accent: string | null;
  navOpen: boolean;
  membersOpen: boolean;
  setUser: (user: PublicUser | null) => void;
  setNavOpen: (open: boolean) => void;
  setMembersOpen: (open: boolean) => void;
  setAppearance: (theme: ThemePreference, accent: string | null) => void;
}

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : true;
}

function browserStorage(): Storage | undefined {
  return typeof localStorage === "undefined" ? undefined : localStorage;
}

const initial = readAppearance(browserStorage(), systemPrefersDark());

if (typeof document !== "undefined") {
  applyAppearance({
    preference: initial.preference,
    accent: initial.accent,
    systemDark: systemPrefersDark(),
    root: document.documentElement,
    storage: browserStorage(),
  });
}

export const useSession = create<SessionState>((set) => ({
  status: "unknown",
  user: null,
  theme: initial.preference,
  accent: initial.accent,
  navOpen: false,
  membersOpen: false,
  setUser: (user) => set({ user, status: user ? "authenticated" : "anonymous" }),
  setNavOpen: (navOpen) => set({ navOpen }),
  setMembersOpen: (membersOpen) => set({ membersOpen }),
  setAppearance: (theme, accent) => {
    const applied = applyAppearance({
      preference: theme,
      accent,
      systemDark: systemPrefersDark(),
      root: document.documentElement,
      storage: browserStorage(),
    });
    set({ theme, accent: applied.accent });
  },
}));

if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", () => {
    const { theme, accent } = useSession.getState();
    if (theme !== "system") return;
    const applied = applyAppearance({
      preference: theme,
      accent,
      systemDark: media.matches,
      root: document.documentElement,
      storage: browserStorage(),
    });
    useSession.setState({ accent: applied.accent });
  });
}
