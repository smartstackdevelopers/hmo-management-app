/**
 * Auth token source for the browser app.
 *
 * Keeps the historical `auth0` / `isAuth0Configured` names so existing dashboard pages continue to
 * call `auth0.getAccessToken()`. Tokens come from the native login cookies, or the local demo
 * cookie (see session.ts).
 */

import { cookies } from "@/compat/headers";
import { DEMO_LOGIN_COOKIE, isWebDemoAuthEnabled } from "@/lib/demoAuth";
import { isNativeAuthEnabled, readNativeAccessToken } from "@/lib/nativeAuth";

/** True when the app can obtain an API access token. */
export function isAuth0Configured(): boolean {
  return isNativeAuthEnabled() || isWebDemoAuthEnabled();
}

type TokenResult = { token: string };

async function getAccessToken(): Promise<TokenResult | undefined> {
  const token = await readNativeAccessToken();
  if (token) return { token };
  if (isWebDemoAuthEnabled()) {
    const jar = await cookies();
    const demoToken = jar.get(DEMO_LOGIN_COOKIE)?.value;
    if (demoToken) return { token: demoToken };
  }
  return undefined;
}

async function getSession(): Promise<{
  user: { sub?: string; email?: string | null; name?: string | null; nickname?: string | null };
} | null> {
  const token = await readNativeAccessToken();
  if (!token) return null;
  // Lightweight session for UI; RBAC still comes from /rbac/me.
  return { user: { sub: "native", email: null, name: "HMore user" } };
}

export const auth0 = isAuth0Configured() ? { getAccessToken, getSession } : null;
