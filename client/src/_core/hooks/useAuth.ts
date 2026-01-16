import { useCallback, useEffect, useMemo, useState } from "react";

type User = {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
};

type UseAuthOptions = {
  redirectOnUnauthenticated?: boolean;
  redirectPath?: string;
};

export function useAuth(options?: UseAuthOptions) {
  const redirectOnUnauthenticated = options?.redirectOnUnauthenticated ?? false;

  const redirectPath = options?.redirectPath ?? "/auth";

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [logoutLoading, setLogoutLoading] = useState(false);

  const fetchMe = useCallback(async () => {
    // Quick check for session cookie existence before fetching
    const hasSessionCookie = document.cookie
      .split(";")
      .some(c => c.trim().startsWith("manus-session="));
    if (!hasSessionCookie && !localStorage.getItem("manus-runtime-user-info")) {
      setUser(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/trpc/auth.me", {
        credentials: "include",
      });

      if (!res.ok) {
        setUser(null);
        return;
      }

      const json = await res.json();
      // tRPC response structure check
      const userData = json?.result?.data?.json || json?.result?.data;

      if (!userData || json.error) {
        setUser(null);
        return;
      }

      setUser(userData);
    } catch (err) {
      setError(err as Error);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setLogoutLoading(true);
    try {
      await fetch("/api/trpc/auth.logout", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
    } catch {
    } finally {
      setUser(null);
      localStorage.removeItem("manus-runtime-user-info");
      setLogoutLoading(false);
      await fetchMe();
    }
  }, [fetchMe]);
  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  useEffect(() => {
    localStorage.setItem("manus-runtime-user-info", JSON.stringify(user));
  }, [user]);

  useEffect(() => {
    if (!redirectOnUnauthenticated) return;
    if (loading || logoutLoading) return;
    if (user) return;
    if (typeof window === "undefined") return;
    if (window.location.pathname === redirectPath) return;

    window.location.replace(redirectPath);
  }, [redirectOnUnauthenticated, redirectPath, loading, logoutLoading, user]);

  const state = useMemo(() => {
    return {
      user,
      loading: loading || logoutLoading,
      error,
      isAuthenticated: Boolean(user),
    };
  }, [user, loading, logoutLoading, error]);

  return {
    ...state,
    refresh: fetchMe,
    logout,
  };
}
