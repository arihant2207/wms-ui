import type { AuthTokens } from "../types/auth";

const ACCESS_STORAGE_KEY = "wms_access_token";
const REFRESH_STORAGE_KEY = "wms_refresh_token";

let memoryTokens: AuthTokens | null = null;

function readFromSessionStorage(): AuthTokens | null {
  try {
    const access = sessionStorage.getItem(ACCESS_STORAGE_KEY);
    const refresh = sessionStorage.getItem(REFRESH_STORAGE_KEY);
    if (access && refresh) {
      return { access, refresh };
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return null;
}

export function getTokens(): AuthTokens | null {
  if (memoryTokens) {
    return memoryTokens;
  }
  const stored = readFromSessionStorage();
  if (stored) {
    memoryTokens = stored;
  }
  return memoryTokens;
}

export function getAccessToken(): string | null {
  return getTokens()?.access ?? null;
}

export function getRefreshToken(): string | null {
  return getTokens()?.refresh ?? null;
}

export function setTokens(tokens: AuthTokens): void {
  memoryTokens = tokens;
  try {
    sessionStorage.setItem(ACCESS_STORAGE_KEY, tokens.access);
    sessionStorage.setItem(REFRESH_STORAGE_KEY, tokens.refresh);
  } catch {
    // Ignore storage errors
  }
}

export function setAccessToken(access: string): void {
  const refresh = getRefreshToken() ?? "";
  setTokens({ access, refresh });
}

export function clearTokens(): void {
  memoryTokens = null;
  try {
    sessionStorage.removeItem(ACCESS_STORAGE_KEY);
    sessionStorage.removeItem(REFRESH_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

