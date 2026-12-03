import type { Tokens } from "./types";

const KEY = "kolo.tokens";
let memory: Tokens | null = null;
let loaded = false;
let generation = 0;
let session = 0;
const listeners = new Set<() => void>();

export function getTokens(): Tokens | null {
  if (!loaded && typeof window !== "undefined") {
    loaded = true;
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null");
      if (
        typeof saved?.accessToken === "string" &&
        typeof saved?.refreshToken === "string"
      )
        memory = saved;
    } catch {
      /* Пошкоджене або недоступне сховище: потрібен повторний вхід. */
    }
  }
  return memory;
}

export function setTokens(value: Tokens | null, preserveSession = false) {
  memory = value;
  loaded = true;
  generation++;
  if (!preserveSession) session++;
  if (typeof window !== "undefined") {
    try {
      if (value) window.sessionStorage.setItem(KEY, JSON.stringify(value));
      else window.sessionStorage.removeItem(KEY);
    } catch {
      /* Вхід працює в пам'яті; після перезавантаження його буде втрачено. */
    }
  }
  listeners.forEach((listener) => listener());
}

export const tokenGeneration = () => generation;
export const tokenSession = () => session;
export function subscribeTokens(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
