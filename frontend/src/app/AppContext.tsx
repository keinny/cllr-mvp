import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CouncilApi } from "../services";
import type { Meeting, Role, SessionUser } from "../types";

interface AppState {
  api: CouncilApi;
  user: SessionUser | null;
  /** Demo sign-in as a sample person. */
  signIn(userId: string): Promise<void>;
  signInWithPassword(email: string, password: string): Promise<void>;
  changePassword(current: string, next: string): Promise<void>;
  signOut(): Promise<void>;
  can(...roles: Role[]): boolean;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ api, initialUser, children }: { api: CouncilApi; initialUser: SessionUser | null; children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(initialUser);

  const signIn = useCallback(
    async (userId: string) => {
      setUser(await api.login(userId));
    },
    [api],
  );

  const signInWithPassword = useCallback(
    async (email: string, password: string) => {
      if (api.accounts) setUser(await api.accounts.signIn(email, password));
    },
    [api],
  );

  const changePassword = useCallback(
    async (current: string, next: string) => {
      if (api.accounts) setUser(await api.accounts.changePassword(current, next));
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
    () => ({ api, user, signIn, signInWithPassword, changePassword, signOut, can: (...roles) => Boolean(user && roles.includes(user.role)) }),
    [api, user, signIn, signInWithPassword, changePassword, signOut],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

/** Signed-in user (pages behind RequireAuth only). */
export function useUser(): SessionUser {
  const { user } = useApp();
  if (!user) throw new Error("No signed-in user");
  return user;
}

export const ROLE_LABELS: Record<Role, string> = {
  councillor: "Councillor",
  clerk: "Committee Clerk",
  secretary: "Council Secretary",
  management: "Management",
  admin: "System Administrator",
};

/** Who writes a meeting's record: the Secretary and ICT, and the clerk for committee meetings. */
export function useCanMinute(): (meeting: Meeting | undefined) => boolean {
  const { can } = useApp();
  return (meeting) => can("secretary", "admin") || (can("clerk") && meeting?.type === "Committee Meeting");
}

export const MINUTE_TAKERS: Role[] = ["clerk", "secretary", "admin"];
