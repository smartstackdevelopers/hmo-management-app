import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { cookies } from "@/compat/headers";
import { DEMO_LOGIN_COOKIE } from "@/lib/demoAuth";
import { NATIVE_ACCESS_COOKIE, NATIVE_REFRESH_COOKIE } from "@/lib/nativeAuth";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

export default function LogoutPage() {
  const navigate = useNavigate();
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const jar = await cookies();
      const refresh = jar.get(NATIVE_REFRESH_COOKIE)?.value;
      if (refresh) {
        await fetch(`${API_BASE}/api/v1/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refresh }),
        }).catch(() => undefined);
      }
      jar.delete(NATIVE_ACCESS_COOKIE);
      jar.delete(NATIVE_REFRESH_COOKIE);
      jar.delete(DEMO_LOGIN_COOKIE);
      if (!cancelled) void navigate("/login", { replace: true });
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate]);
  return <p className="p-8 text-sm text-slate-600">Signing out…</p>;
}
