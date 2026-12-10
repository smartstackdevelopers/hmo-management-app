import * as dev from "react/jsx-dev-runtime";
import { AsyncServerComponent, isAsyncFunction } from "./AsyncServerComponent";

export const Fragment = dev.Fragment;

export function jsxDEV(
  type: unknown,
  props: Record<string, unknown>,
  key: string | undefined,
  isStatic: boolean,
  source: unknown,
  self: unknown,
) {
  if (isAsyncFunction(type)) {
    return dev.jsxDEV(AsyncServerComponent as never, { __fn: type, __props: props }, key, isStatic, source as never, self);
  }
  return dev.jsxDEV(type as never, props, key, isStatic, source as never, self);
}

export type { JSX } from "react/jsx-dev-runtime";
