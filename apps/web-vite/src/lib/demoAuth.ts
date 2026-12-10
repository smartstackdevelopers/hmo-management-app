// Distinct from the legacy Next app's HttpOnly cookie so both can run on localhost side by side.
export const DEMO_LOGIN_COOKIE = "hmore_spa_demo_token";

export function isWebDemoAuthEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_AUTH === "1" || process.env.NEXT_PUBLIC_DEMO_AUTH === "true";
}
