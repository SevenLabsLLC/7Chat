import type { PublicUser } from "@7chat/types";
import type { ThemePreference } from "@7chat/ui";
import { create } from "zustand";
import { applyAppearance, readAppearance } from "@/lib/appearance";
import {
  MEMBERS_COLLAPSED_KEY,
  REDUCED_MOTION_KEY,
  SIDEBAR_COLLAPSED_KEY,
  applyReducedMotion,
  readFlag,
  writeFlag,
} from "@/lib/shell-prefs";

export type AuthStatus = "unknown" | "anonymous" | "authenticated";
export type { ThemePreference };

interface SessionState {
  status: AuthStatus;
  user: PublicUser | null;
  theme: ThemePreference;
  accent: string | null;
  navOpen: boolean;
  membersOpen: boolean;
  sidebarCollapsed: boolean;
  membersCollapsed: boolean;
  reducedMotion: boolean;
  setUser: (user: PublicUser | null) => void;
  setNavOpen: (open: boolean) => void;
  setMembersOpen: (open: boolean) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMembersCollapsed: (collapsed: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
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

const initialReducedMotion = readFlag(browserStorage(), REDUCED_MOTION_KEY);

if (typeof document !== "undefined") {
  applyAppearance({
    preference: initial.preference,
    accent: initial.accent,
    systemDark: systemPrefersDark(),
    root: document.documentElement,
    storage: browserStorage(),
  });
  applyReducedMotion(document.documentElement, initialReducedMotion);
}

export const useSession = create<SessionState>((set) => ({
  status: "unknown",
  user: null,
  theme: initial.preference,
  accent: initial.accent,
  navOpen: false,
  membersOpen: false,
  sidebarCollapsed: readFlag(browserStorage(), SIDEBAR_COLLAPSED_KEY),
  membersCollapsed: readFlag(browserStorage(), MEMBERS_COLLAPSED_KEY),
  reducedMotion: initialReducedMotion,
  setUser: (user) => set({ user, status: user ? "authenticated" : "anonymous" }),
  setNavOpen: (navOpen) => set({ navOpen }),
  setMembersOpen: (membersOpen) => set({ membersOpen }),
  setSidebarCollapsed: (sidebarCollapsed) => {
    writeFlag(browserStorage(), SIDEBAR_COLLAPSED_KEY, sidebarCollapsed);
    set({ sidebarCollapsed });
  },
  setMembersCollapsed: (membersCollapsed) => {
    writeFlag(browserStorage(), MEMBERS_COLLAPSED_KEY, membersCollapsed);
    set({ membersCollapsed });
  },
  setReducedMotion: (reducedMotion) => {
    writeFlag(browserStorage(), REDUCED_MOTION_KEY, reducedMotion);
    if (typeof document !== "undefined") applyReducedMotion(document.documentElement, reducedMotion);
    set({ reducedMotion });
  },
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
