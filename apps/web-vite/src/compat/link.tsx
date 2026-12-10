import type { AnchorHTMLAttributes, ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";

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
  if (/^(https?:|mailto:|tel:|#)/.test(to) || to.startsWith("/auth/login")) {
    return (
      <a href={to} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <RouterLink to={to} replace={replace} {...rest}>
      {children}
    </RouterLink>
  );
}
