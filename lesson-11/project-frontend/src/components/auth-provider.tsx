"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { api, ApiError, messageOf } from "@/lib/api";
import {
  getTokens,
  setTokens,
  subscribeTokens,
  tokenGeneration,
} from "@/lib/tokens";
import type { Credentials, User } from "@/lib/types";

type Auth = {
  user: User | null;
  loading: boolean;
  error: string | null;
  notice: string | null;
  notify: (message: string | null) => void;
  reload: () => Promise<void>;
  login: (data: Credentials) => Promise<void>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, notify] = useState<string | null>(null);
  const restoreFlight = useRef<Promise<void> | null>(null);

  const reload = useCallback(() => {
    if (restoreFlight.current) return restoreFlight.current;
    setLoading(true);
    setError(null);
    const pending = (async () => {
      if (!getTokens()) {
        setUser(null);
        return;
      }
      try {
        const { user: current } = await api.me();
        if (getTokens()) setUser(current);
      } catch (failure) {
        if (failure instanceof ApiError && failure.status === 401)
          setUser(null);
        else setError(messageOf(failure));
      }
    })().finally(() => {
      setLoading(false);
      restoreFlight.current = null;
    });
    restoreFlight.current = pending;
    return pending;
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeTokens(() => {
      if (!getTokens()) {
        setUser(null);
        setError(null);
      }
    });
    void reload();
    return unsubscribe;
  }, [reload]);

  async function login(data: Credentials) {
    const generation = tokenGeneration();
    const result = await api.login(data);
    if (generation !== tokenGeneration()) return;
    setTokens({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
    setUser(result.user);
    setError(null);
    notify(null);
  }

  async function logout() {
    try {
      await api.logout();
      notify("Ви вийшли з акаунта.");
    } catch {
      notify(
        "Ви вийшли на цьому пристрої. Сервер не підтвердив відкликання токена.",
      );
    } finally {
      setTokens(null);
      setUser(null);
      setError(null);
    }
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, error, notice, notify, reload, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider is required");
  return context;
}
