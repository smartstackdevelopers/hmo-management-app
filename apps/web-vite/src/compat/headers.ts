/**
 * Browser replacement for next/headers `cookies()`. Tokens live in ordinary (non-HttpOnly)
 * cookies because there is no server to hold them; the API still validates every request.
 */

type CookieOptions = { maxAge?: number; path?: string; sameSite?: "lax" | "strict" | "none"; secure?: boolean; httpOnly?: boolean };

function readAll(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of document.cookie.split("; ")) {
    if (!part) continue;
    const index = part.indexOf("=");
    if (index < 0) continue;
    out[part.slice(0, index)] = decodeURIComponent(part.slice(index + 1));
  }
  return out;
}

export async function cookies() {
  return {
    get(name: string): { name: string; value: string } | undefined {
      const value = readAll()[name];
      return value === undefined ? undefined : { name, value };
    },
    has(name: string): boolean {
      return readAll()[name] !== undefined;
    },
    set(name: string, value: string, options: CookieOptions = {}): void {
      const parts = [`${name}=${encodeURIComponent(value)}`, `path=${options.path ?? "/"}`, `samesite=${options.sameSite ?? "lax"}`];
      if (options.maxAge !== undefined) parts.push(`max-age=${options.maxAge}`);
      // A Secure cookie is silently dropped by browsers on plain http (except localhost), which would make
      // every sign-in bounce back to /login. Only add it when the page is actually served over https.
      if (options.secure && window.location.protocol === "https:") parts.push("secure");
      document.cookie = parts.join("; ");
    },
    delete(name: string): void {
      document.cookie = `${name}=; path=/; max-age=0`;
    },
  };
}
