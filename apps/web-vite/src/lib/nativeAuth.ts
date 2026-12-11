/**
 * Native HMore web authentication (Prompt 12).
 * Access + refresh tokens issued by FastAPI are kept in cookies (there is no server in this SPA).
 * The access token lives 15 minutes; when its cookie has expired we trade the refresh token for a new
 * pair instead of sending the person back to sign in.
 */

import { cookies } from "@/compat/headers";

// Distinct from the legacy Next app's HttpOnly cookies so both can run on localhost side by side.
export const NATIVE_ACCESS_COOKIE = "hmore_spa_access_token";
export const NATIVE_REFRESH_COOKIE = "hmore_spa_refresh_token";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
const REFRESH_COOKIE_SECONDS = 60 * 60 * 24 * 14;

export function isNativeAuthEnabled(): boolean {
  // Stakeholder default: native auth on. Set NEXT_PUBLIC_NATIVE_AUTH=0 only for emergency Auth0 experiments.
  return process.env.NEXT_PUBLIC_NATIVE_AUTH !== "0";
}

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: maxAgeSeconds,
  };
}

let refreshInFlight: Promise<string | null> | null = null;

async function runRefresh(): Promise<string | null> {
  const jar = await cookies();
  const refreshToken = jar.get(NATIVE_REFRESH_COOKIE)?.value?.trim();
  if (!refreshToken) return null;
  try {
    const response = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    if (response.ok) {
      const payload = (await response.json()) as { access_token: string; refresh_token: string; expires_in?: number };
      jar.set(NATIVE_ACCESS_COOKIE, payload.access_token, cookieOptions(payload.expires_in || 900));
      jar.set(NATIVE_REFRESH_COOKIE, payload.refresh_token, cookieOptions(REFRESH_COOKIE_SECONDS));
      return payload.access_token;
    }
  } catch {
    // Network blip: treat like a failed refresh below, but keep the cookies so a retry can work.
    return jar.get(NATIVE_ACCESS_COOKIE)?.value?.trim() || null;
  }
  // Refresh tokens rotate, so another browser tab may have just used ours and stored a fresh pair.
  const rotated = jar.get(NATIVE_ACCESS_COOKIE)?.value?.trim();
  if (rotated) return rotated;
  jar.delete(NATIVE_ACCESS_COOKIE);
  jar.delete(NATIVE_REFRESH_COOKIE);
  return null;
}

export async function readNativeAccessToken(): Promise<string | null> {
  const jar = await cookies();
  const current = jar.get(NATIVE_ACCESS_COOKIE)?.value?.trim();
  if (current) return current;
  if (!jar.get(NATIVE_REFRESH_COOKIE)?.value) return null;
  // One refresh at a time per tab (the token rotates, a second call with the old one would fail).
  refreshInFlight ??= runRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

export async function readNativeRefreshToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(NATIVE_REFRESH_COOKIE)?.value?.trim() || null;
}