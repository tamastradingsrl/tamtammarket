import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@tamtam/shared";

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  activeStoreId: string | null;
  activeTerminalId: string | null;
  setAuth: (user: User, accessToken: string, refreshToken: string) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setActiveStore: (storeId: string, terminalId: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      activeStoreId: null,
      activeTerminalId: null,
      setAuth: (user, accessToken, refreshToken) =>
        set({ user, accessToken, refreshToken }),
      setTokens: (accessToken, refreshToken) =>
        set({ accessToken, refreshToken }),
      setActiveStore: (storeId, terminalId) =>
        set({ activeStoreId: storeId, activeTerminalId: terminalId }),
      logout: () =>
        set({ user: null, accessToken: null, refreshToken: null, activeStoreId: null, activeTerminalId: null }),
    }),
    {
      name: "tamtam-auth",
      partialize: (s) => ({
        user: s.user,
        refreshToken: s.refreshToken,
        activeStoreId: s.activeStoreId,
        activeTerminalId: s.activeTerminalId,
      }),
    }
  )
);
