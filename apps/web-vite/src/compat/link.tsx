import type { AnchorHTMLAttributes, ReactNode } from "react";
import { useEffect } from "react";
import { Link as RouterLink } from "react-router-dom";
import { prefetchRoute, prefetchRouteWhenIdle } from "@/router/prefetch";

type UrlObject = { pathname?: string; query?: Record<string, string | number | boolean | undefined>; hash?: string };

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | UrlObject;
  prefetch?: boolean | null;
  scroll?: boolean;
  replace?: boolean;
  children?: ReactNode;
};

function toHref(href: string | UrlObject): string {
  if (typeof href === "string") return href;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(href.query ?? {})) {
    if (value !== undefined) params.set(key, String(value));
  }
  const query = params.toString();
  return `${href.pathname ?? ""}${query ? `?${query}` : ""}${href.hash ? `#${href.hash.replace(/^#/, "")}` : ""}`;
}

export default function Link({ href, prefetch: _prefetch, scroll: _scroll, replace, children, ...rest }: LinkProps) {
  const to = toHref(href);
  const internal = !(/^(https?:|mailto:|tel:|#)/.test(to) || to.startsWith("/auth/login"));
  useEffect(() => {
    if (internal) prefetchRouteWhenIdle(to);
  }, [internal, to]);
  if (!internal) {
    return (
      <a href={to} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <RouterLink
      to={to}
      replace={replace}
      {...rest}
      onMouseEnter={(event) => {
        prefetchRoute(to);
        rest.onMouseEnter?.(event);
      }}
      onTouchStart={(event) => {
        prefetchRoute(to);
        rest.onTouchStart?.(event);
      }}
    >
      {children}
    </RouterLink>
  );
}
