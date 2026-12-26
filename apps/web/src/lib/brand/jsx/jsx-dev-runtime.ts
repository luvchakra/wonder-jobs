/** The same for `next dev` and the unit tests (jsx-runtime.ts). */
import * as React from "react/jsx-dev-runtime";
import { rename } from "./rename";

type JsxDev = (type: unknown, props: Record<string, unknown>, ...rest: unknown[]) => unknown;
const { jsxDEV: reactJsxDEV } = React as unknown as { jsxDEV: JsxDev };

export type { JSX } from "react/jsx-dev-runtime";
export const Fragment = React.Fragment;
export const jsxDEV: JsxDev = (type, props, ...rest) => reactJsxDEV(type, rename(type, props), ...rest);
