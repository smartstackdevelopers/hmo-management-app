import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

type RefreshValue = { nonce: number; refresh: () => void };

export const RefreshContext = createContext<RefreshValue>({ nonce: 0, refresh: () => undefined });

let externalRefresh: () => void = () => undefined;

/** Re-runs every async page/layout (the equivalent of router.refresh() / revalidatePath()). */
export function refreshAll(): void {
  externalRefresh();
}

export function RefreshProvider({ children }: { children: ReactNode }) {
  const [nonce, setNonce] = useState(0);
  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  useEffect(() => {
    externalRefresh = refresh;
    return () => {
      externalRefresh = () => undefined;
    };
  }, [refresh]);
  const value = useMemo(() => ({ nonce, refresh }), [nonce, refresh]);
  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}
