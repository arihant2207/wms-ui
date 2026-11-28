import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  fetchMeRequest,
  loginRequest,
  registerLogoutHandler,
} from "../api/client";
import { clearTokens, getTokens, setTokens } from "../api/tokenStore";
import type { Role, User } from "../types/auth";

export const ROLE_DEFAULT_ROUTE: Record<Role, string> = {
  technician: "/operations",
  auditor: "/dashboard",
  admin: "/operations",
};

export const ROLE_ALLOWED_ROUTES: Record<Role, string[]> = {
  technician: ["/operations", "/shuttle"],
  auditor: ["/operations", "/shuttle", "/dashboard"],
  admin: ["/operations", "/shuttle", "/dashboard", "/admin/users"],
};

export function isRouteAllowedForRole(role: Role, path: string): boolean {
  return ROLE_ALLOWED_ROUTES[role].includes(path);
}

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    return getTokens() !== null;
  });

  const logout = useCallback(() => {
    clearTokens();
    setUser(null);
  }, []);

  useEffect(() => {
    registerLogoutHandler(logout);
    return () => {
      registerLogoutHandler(null);
    };
  }, [logout]);

  useEffect(() => {
    const existing = getTokens();
    if (!existing) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    fetchMeRequest()
      .then((me) => {
        if (!cancelled) {
          setUser(me);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearTokens();
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const tokens = await loginRequest(username, password);
    setTokens(tokens);
    try {
      const me = await fetchMeRequest();
      setUser(me);
      return me;
    } catch (error) {
      clearTokens();
      setUser(null);
      throw error;
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      login,
      logout,
    }),
    [user, isLoading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

