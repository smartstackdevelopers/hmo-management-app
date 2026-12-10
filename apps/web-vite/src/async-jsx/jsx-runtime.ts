import * as prod from "react/jsx-runtime";
import { AsyncServerComponent, isAsyncFunction } from "./AsyncServerComponent";

export const Fragment = prod.Fragment;

function wrap(type: unknown, props: Record<string, unknown>): [unknown, Record<string, unknown>] {
  if (isAsyncFunction(type)) return [AsyncServerComponent, { __fn: type, __props: props }];
  return [type, props];
}

export function jsx(type: unknown, props: Record<string, unknown>, key?: string) {
  const [t, p] = wrap(type, props);
  return prod.jsx(t as never, p, key);
}

export function jsxs(type: unknown, props: Record<string, unknown>, key?: string) {
  const [t, p] = wrap(type, props);
  return prod.jsxs(t as never, p, key);
}

export type { JSX } from "react/jsx-runtime";
