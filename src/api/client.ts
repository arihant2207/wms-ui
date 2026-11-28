import type { ApiErrorBody, AuthTokens, User } from "../types/auth";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setAccessToken,
} from "./tokenStore";

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

type LogoutHandler = () => void;

let onLogoutHandler: LogoutHandler | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function registerLogoutHandler(handler: LogoutHandler | null): void {
  onLogoutHandler = handler;
}

export function getApiBaseUrl(): string {
  const configured =
    (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
    (import.meta.env.API_BASE_URL as string | undefined) ||
    (import.meta.env.REACT_APP_API_BASE_URL as string | undefined);
  return (configured ?? "").replace(/\/+$/, "");
}

function buildUrl(path: string): string {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  const fallbackMessage = response.statusText || "Request failed.";
  try {
    const data = (await response.json()) as Partial<ApiErrorBody> | null;
    if (data && typeof data === "object") {
      const code = typeof data.code === "string" ? data.code : "error";
      const message =
        typeof data.message === "string" && data.message.trim() !== ""
          ? data.message
          : fallbackMessage;
      const fields =
        data.fields && typeof data.fields === "object" ? data.fields : {};
      return new ApiError(response.status, code, message, fields);
    }
  } catch {
    // Non-JSON error response
  }
  return new ApiError(response.status, "error", fallbackMessage, {});
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const refresh = getRefreshToken();
    if (!refresh) {
      return null;
    }

    try {
      const response = await fetch(buildUrl("/api/auth/refresh/"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refresh }),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as { access?: string };
      if (!data.access) {
        return null;
      }

      setAccessToken(data.access);
      return data.access;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

function forceLogout(): void {
  clearTokens();
  onLogoutHandler?.();
}

export interface ApiFetchOptions extends RequestInit {
  skipAuth?: boolean;
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const { skipAuth = false, headers: customHeaders, ...rest } = options;

  const makeRequest = async (accessToken: string | null): Promise<Response> => {
    const headers = new Headers(customHeaders);
    if (!headers.has("Content-Type") && rest.body !== undefined) {
      headers.set("Content-Type", "application/json");
    }
    if (!skipAuth && accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
    return fetch(buildUrl(path), {
      ...rest,
      headers,
    });
  };

  let response = await makeRequest(skipAuth ? null : getAccessToken());

  const isAuthEndpoint =
    path === "/api/auth/login/" || path === "/api/auth/refresh/";

  if (response.status === 401 && !skipAuth && !isAuthEndpoint) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      response = await makeRequest(newAccess);
    } else {
      forceLogout();
      throw await parseErrorResponse(response);
    }

    if (response.status === 401) {
      forceLogout();
      throw await parseErrorResponse(response);
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function loginRequest(
  username: string,
  password: string,
): Promise<AuthTokens> {
  return apiFetch<AuthTokens>("/api/auth/login/", {
    method: "POST",
    skipAuth: true,
    body: JSON.stringify({ username, password }),
  });
}

export function fetchMeRequest(): Promise<User> {
  return apiFetch<User>("/api/auth/me/", {
    method: "GET",
  });
}

