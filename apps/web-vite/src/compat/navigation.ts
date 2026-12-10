import { useContext, useMemo } from "react";
import { useLocation, useNavigate, useParams as useRouterParams, useSearchParams as useRouterSearchParams } from "react-router-dom";
import { RefreshContext } from "./refresh";

/** Thrown by redirect(); caught by the route error boundary, which navigates. */
export class RedirectSignal extends Error {
  readonly url: string;
  constructor(url: string) {
    super(`REDIRECT:${url}`);
    this.url = url;
  }
}

export class NotFoundSignal extends Error {
  constructor() {
    super("NOT_FOUND");
  }
}

export function redirect(url: string): never {
  throw new RedirectSignal(url);
}

export function permanentRedirect(url: string): never {
  throw new RedirectSignal(url);
}

export function notFound(): never {
  throw new NotFoundSignal();
}

export function useRouter() {
  const navigate = useNavigate();
  const { refresh } = useContext(RefreshContext);
  return useMemo(
    () => ({
      push: (url: string) => void navigate(url),
      replace: (url: string) => void navigate(url, { replace: true }),
      back: () => void navigate(-1),
      forward: () => void navigate(1),
      refresh,
      prefetch: (_url: string) => undefined,
    }),
    [navigate, refresh],
  );
}

export function usePathname(): string {
  return useLocation().pathname;
}

export function useSearchParams(): URLSearchParams {
  return useRouterSearchParams()[0];
}

export function useParams<T extends Record<string, string> = Record<string, string>>(): T {
  return useRouterParams() as unknown as T;
}
