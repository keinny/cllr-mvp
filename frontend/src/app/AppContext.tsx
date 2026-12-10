import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CouncilApi } from "../services";
import type { DemoUser, Role } from "../types";

interface AppState {
  api: CouncilApi;
  user: DemoUser | null;
  signIn(userId: string): Promise<void>;
  signOut(): Promise<void>;
  can(...roles: Role[]): boolean;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ api, initialUser, children }: { api: CouncilApi; initialUser: DemoUser | null; children: ReactNode }) {
  const [user, setUser] = useState<DemoUser | null>(initialUser);

  const signIn = useCallback(
    async (userId: string) => {
      setUser(await api.login(userId));
    },
    [api],
  );

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  }, [api]);

  // If the server session expires, the next 401 sends the user back to sign-in.
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener("cc:session-expired", onExpired);
    return () => window.removeEventListener("cc:session-expired", onExpired);
  }, []);

  const value = useMemo<AppState>(
    () => ({ api, user, signIn, signOut, can: (...roles) => Boolean(user && roles.includes(user.role)) }),
    [api, user, signIn, signOut],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

/** Signed-in user (pages behind RequireAuth only). */
export function useUser(): DemoUser {
  const { user } = useApp();
  if (!user) throw new Error("No signed-in user");
  return user;
}

export const ROLE_LABELS: Record<Role, string> = {
  councillor: "Councillor",
  secretary: "Council Secretary",
  management: "Management",
  admin: "System Administrator",
};
