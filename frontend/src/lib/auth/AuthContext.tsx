import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authApi } from "@/lib/api/auth";
import { ApiError, isAuthRejectionStatus } from "@/lib/api/client";
import { tokenStore } from "./tokenStore";
import type { User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: {
    full_name: string;
    email: string;
    password: string;
    confirm_password?: string;
  }) => Promise<User>;
  setSession: (accessToken: string, refreshToken: string | null | undefined, user: User) => void;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const qc = useQueryClient();
  const mountedRef = useRef(true);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    let active = true;
    (async () => {
      if (!tokenStore.getAccess()) {
        setLoading(false);
        return;
      }
      try {
        const me = await authApi.me();
        if (active) setUser(me);
      } catch (err) {
        // Only clear persisted tokens on a genuine 401/403 while this provider is still mounted.
        // Never wipe localStorage on aborted fetches or transient navigation cancellations.
        if (active && err instanceof ApiError && isAuthRejectionStatus(err.status)) {
          tokenStore.clear();
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      mountedRef.current = false;
    };
  }, []);

  const login: AuthContextValue["login"] = async (email, password) => {
    const res = await authApi.login({ email, password });
    tokenStore.set(res.access_token, res.refresh_token);
    setUser(res.user);
    qc.clear();
    return res.user;
  };

  const register: AuthContextValue["register"] = async (data) => {
    const res = await authApi.register(data);
    tokenStore.set(res.access_token, res.refresh_token);
    setUser(res.user);
    qc.clear();
    return res.user;
  };

  const logout = useCallback(() => {
    // Notify the server while the access token is still available (the client
    // discards its tokens either way — JWTs are stateless).
    authApi.logout().catch(() => {});
    tokenStore.clear();
    setUser(null);
    qc.clear();
  }, [qc]);

  const refresh = useCallback(async () => {
    if (refreshInFlightRef.current) return refreshInFlightRef.current;
    const refreshToken = tokenStore.getRefresh();
    if (!refreshToken) {
      logout();
      return;
    }
    const work = (async () => {
      try {
        const res = await authApi.refresh(refreshToken);
        tokenStore.setAccess(res.access_token);
        if (res.refresh_token) tokenStore.setRefresh(res.refresh_token);
        // Re-fetch the user profile with the new token.
        const me = await authApi.me();
        if (mountedRef.current) setUser(me);
      } catch (err) {
        // Only clear session state on an explicit authentication rejection (401/403).
        // AbortError, unmount/reload cancellations, network errors, and 5xx responses
        // must preserve valid persisted tokens.
        if (mountedRef.current && err instanceof ApiError && isAuthRejectionStatus(err.status)) {
          logout();
        }
      } finally {
        refreshInFlightRef.current = null;
      }
    })();
    refreshInFlightRef.current = work;
    return work;
  }, [logout]);

  const setSession: AuthContextValue["setSession"] = (accessToken, refreshToken, nextUser) => {
    if (refreshToken) {
      tokenStore.set(accessToken, refreshToken);
    } else {
      tokenStore.setAccess(accessToken);
    }
    setUser(nextUser);
    qc.clear();
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh, setSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
