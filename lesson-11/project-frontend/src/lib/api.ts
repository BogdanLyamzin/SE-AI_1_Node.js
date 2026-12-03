import { getTokens, setTokens, tokenGeneration, tokenSession } from "./tokens";
import type {
  Category,
  Contact,
  ContactFields,
  ContactsResponse,
  Credentials,
  LoginResponse,
  Registration,
  Tokens,
  User,
} from "./types";

export const BACKEND_URL = (
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3000"
).replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function errorText(
  status: number,
  data: { message?: string; error?: string; details?: unknown } | null,
) {
  const message = data?.message || data?.error || "";
  if (status === 401)
    return "Вхід завершився або дані для входу неправильні. Увійдіть знову.";
  if (/Username.*taken/i.test(message))
    return "Це ім’я користувача вже зайняте.";
  if (/Email.*taken/i.test(message))
    return "Ця електронна пошта вже зареєстрована.";
  if (/File too large/i.test(message))
    return "Розмір фото має бути не більше 5 МБ.";
  if (/Allow only/i.test(message)) return "Оберіть фото JPG, PNG або WebP.";
  if (/Unique constraint/i.test(message))
    return "Запис із такими унікальними даними вже існує. Перевірте пошту, телефон або назву категорії.";
  if (status === 404) return "Запис не знайдено.";
  if (status === 400)
    return "Перевірте заповнення полів. Дані не відповідають вимогам сервера.";
  if (status === 409) return "Такі дані вже використовуються.";
  return "Сервер не зміг виконати запит. Спробуйте ще раз.";
}

async function send<T>(
  path: string,
  init: RequestInit,
  token?: string,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(`${BACKEND_URL}/api${path}`, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ApiError(
      0,
      "Не вдалося з’єднатися із сервером. Перевірте з’єднання та повторіть спробу.",
    );
  }
  if (response.status === 204 && response.ok) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(response.status, errorText(response.status, data), data);
  return data as T;
}

let refreshFlight: { generation: number; promise: Promise<Tokens> } | null =
  null;

export function refreshTokens(): Promise<Tokens> {
  const tokens = getTokens();
  const generation = tokenGeneration();
  if (!tokens)
    return Promise.reject(new ApiError(401, "Увійдіть, щоб продовжити."));
  if (refreshFlight?.generation === generation) return refreshFlight.promise;
  const promise = send<Tokens>("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken: tokens.refreshToken }),
  })
    .then((next) => {
      // Не відновлюємо старий акаунт після logout або нового login.
      if (tokenGeneration() !== generation)
        throw new ApiError(401, "Стан входу змінився. Повторіть вхід.");
      if (!next?.accessToken || !next?.refreshToken)
        throw new ApiError(502, "Некоректна відповідь сервера авторизації.");
      setTokens(next, true);
      return next;
    })
    .catch((error) => {
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        tokenGeneration() === generation
      )
        setTokens(null);
      throw error;
    })
    .finally(() => {
      if (refreshFlight?.promise === promise) refreshFlight = null;
    });
  refreshFlight = { generation, promise };
  return promise;
}

// exp читаємо лише для завчасного refresh. Довіряти JWT може тільки сервер.
export async function freshAccessToken(): Promise<string> {
  const tokens = getTokens();
  if (!tokens) throw new ApiError(401, "Увійдіть, щоб продовжити.");
  let expiresSoon = false;
  try {
    const payload = JSON.parse(
      atob(
        tokens.accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"),
      ),
    );
    expiresSoon =
      typeof payload.exp === "number" &&
      payload.exp * 1000 <= Date.now() + 15000;
  } catch {
    /* Сервер поверне помилку, якщо токен некоректний. */
  }
  return expiresSoon ? (await refreshTokens()).accessToken : tokens.accessToken;
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
  authenticated = true,
): Promise<T> {
  const tokens = getTokens();
  const session = tokenSession();
  if (authenticated && !tokens)
    throw new ApiError(401, "Увійдіть, щоб продовжити.");
  try {
    return await send<T>(
      path,
      init,
      authenticated ? tokens?.accessToken : undefined,
    );
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || !authenticated)
      throw error;
    if (session !== tokenSession()) throw error;
    // Інший паралельний запит уже міг завершити refresh, поки цей отримував 401.
    const current = getTokens();
    if (!current) throw error;
    const next =
      current.accessToken !== tokens?.accessToken
        ? current
        : await refreshTokens();
    if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    try {
      return await send<T>(path, init, next.accessToken);
    } catch (retryError) {
      if (
        retryError instanceof ApiError &&
        retryError.status === 401 &&
        getTokens()?.accessToken === next.accessToken
      )
        setTokens(null);
      throw retryError;
    }
  }
}

export const api = {
  register: (data: Registration) =>
    request<{ user: User }>(
      "/auth/register",
      { method: "POST", body: JSON.stringify(data) },
      false,
    ),
  login: (data: Credentials) =>
    request<LoginResponse>(
      "/auth/login",
      { method: "POST", body: JSON.stringify(data) },
      false,
    ),
  me: () => request<{ user: User }>("/auth/me"),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  contacts: (
    query: {
      page: number;
      limit: number;
      sort: "newest" | "oldest";
      search: string;
    },
    signal?: AbortSignal,
  ) =>
    request<ContactsResponse>(
      `/contacts?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}`,
      { signal },
    ),
  contact: (id: number, signal?: AbortSignal) =>
    request<Contact | null>(`/contacts/${id}`, { signal }),
  createContact: (body: FormData) =>
    request<Contact>("/contacts", { method: "POST", body }),
  updateContact: (id: number, body: Partial<ContactFields>) =>
    request<Contact>(`/contacts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteContact: (id: number) =>
    request<void>(`/contacts/${id}`, { method: "DELETE" }),
  categories: (signal?: AbortSignal) =>
    request<Category[]>("/categories", { signal }),
  createCategory: (name: string) =>
    request<Category>("/categories", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
};

export function messageOf(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Виникла помилка. Спробуйте ще раз.";
}
