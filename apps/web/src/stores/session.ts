import type { PublicUser } from "@7chat/types";
import { create } from "zustand";

export type AuthStatus = "unknown" | "anonymous" | "authenticated";
export type ThemeName = "dark" | "light";

interface SessionState {
  status: AuthStatus;
  user: PublicUser | null;
  theme: ThemeName;
  navOpen: boolean;
  membersOpen: boolean;
  setUser: (user: PublicUser | null) => void;
  setNavOpen: (open: boolean) => void;
  setMembersOpen: (open: boolean) => void;
  setTheme: (theme: ThemeName) => void;
  toggleTheme: () => void;
}

function applyTheme(theme: ThemeName) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.classList.toggle("light", theme === "light");
  localStorage.setItem("7chat-theme", theme);
}

function initialTheme(): ThemeName {
  if (typeof localStorage === "undefined") return "dark";
  return localStorage.getItem("7chat-theme") === "light" ? "light" : "dark";
}

export const useSession = create<SessionState>((set, get) => ({
  status: "unknown",
  user: null,
  theme: initialTheme(),
  navOpen: false,
  membersOpen: false,
  setUser: (user) => set({ user, status: user ? "authenticated" : "anonymous" }),
  setNavOpen: (navOpen) => set({ navOpen }),
  setMembersOpen: (membersOpen) => set({ membersOpen }),
  setTheme: (theme) => {
    applyTheme(theme);
    set({ theme });
  },
  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    applyTheme(next);
    set({ theme: next });
  },
}));

applyTheme(initialTheme());
