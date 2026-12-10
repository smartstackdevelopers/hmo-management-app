import { createElement, use, useContext, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { RefreshContext } from "@/compat/refresh";

/**
 * Runs `async function` components (the server-component style used by every page and layout in
 * this app) in the browser. React 19 supports `use(promise)`, so each async component becomes a
 * suspending wrapper. Results are cached per navigation, per refresh and per serialisable props, so
 * re-renders do not refetch.
 */
type AsyncFn = (props: Record<string, unknown>) => Promise<ReactNode>;

const cache = new Map<string, Promise<ReactNode>>();
const fnIds = new WeakMap<object, number>();
let nextFnId = 1;
const MAX_ENTRIES = 400;

function fnId(fn: AsyncFn): number {
  let id = fnIds.get(fn);
  if (id === undefined) {
    id = nextFnId++;
    fnIds.set(fn, id);
  }
  return id;
}

function serialise(props: Record<string, unknown>): string {
  try {
    return JSON.stringify(props, (_key, value: unknown) => {
      if (typeof value === "function" || value instanceof Promise) return undefined;
      if (value && typeof value === "object" && "$$typeof" in value) return undefined;
      return value;
    });
  } catch {
    return "";
  }
}

export function isAsyncFunction(type: unknown): type is AsyncFn {
  return typeof type === "function" && type.constructor?.name === "AsyncFunction";
}

export function AsyncServerComponent(input: { __fn: AsyncFn; __props: Record<string, unknown> }): ReactNode {
  const location = useLocation();
  const { nonce } = useContext(RefreshContext);
  const key = `${fnId(input.__fn)}|${location.key}|${nonce}|${serialise(input.__props)}`;
  let entry = cache.get(key);
  if (!entry) {
    entry = Promise.resolve().then(() => input.__fn(input.__props));
    cache.set(key, entry);
    if (cache.size > MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
  }
  return use(entry);
}

export { createElement };
