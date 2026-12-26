/**
 * React's JSX runtime with the branding's names in place of the built-in ones (rename.ts). Every component is compiled
 * against it (`jsxImportSource` in tsconfig.json), so a page nobody has written yet follows the branding too.
 */
import * as React from "react/jsx-runtime";
import { rename } from "./rename";

export type { JSX } from "react/jsx-runtime";
export const Fragment = React.Fragment;
export const jsx: typeof React.jsx = (type, props, key) => React.jsx(type, rename(type, props as Record<string, unknown>), key);
export const jsxs: typeof React.jsxs = (type, props, key) => React.jsxs(type, rename(type, props as Record<string, unknown>), key);
