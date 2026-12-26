/**
 * What the JSX runtime does to an element's props before React sees them: the built-in names in its text, and in the
 * few attributes people read or hear, become the branding's (domain/platform/brand.ts).
 *
 * Only text written between tags and those attributes. A form field's value is never touched, so nothing a person
 * types changes. An element showing what a person or a company wrote carries `data-as-written`, and is left alone.
 */
import { renames } from "@/domain/platform/brand";
import { branded, currentBrand } from "../current";

const READ = ["title", "alt", "placeholder", "aria-label", "aria-description", "aria-roledescription", "aria-placeholder", "aria-valuetext"] as const;
/** On a component these are read as text too; its `title` may be data, so that waits until it reaches an element. */
const READ_ON_COMPONENT = ["alt", "aria-label"] as const;
/** Their text is code or a field's content. */
const LEFT_ALONE = new Set<unknown>(["script", "style", "textarea"]);

type Props = Record<string, unknown>;

export function rename(type: unknown, props: Props): Props {
  if (!props || !renames(currentBrand()) || LEFT_ALONE.has(type) || props["data-as-written"] !== undefined) return props;
  let out: Props | null = null;
  const set = (key: string, value: unknown) => {
    out ??= { ...props };
    out[key] = value;
  };
  const { children } = props;
  if (typeof children === "string") {
    const now = branded(children);
    if (now !== children) set("children", now);
  } else if (Array.isArray(children) && children.some((c) => typeof c === "string" && branded(c) !== c)) {
    set("children", children.map((c: unknown) => (typeof c === "string" ? branded(c) : c)));
  }
  const host = typeof type === "string";
  for (const key of host ? READ : READ_ON_COMPONENT) {
    const value = props[key];
    if (typeof value !== "string") continue;
    const now = branded(value);
    if (now !== value) set(key, now);
  }
  if (host && typeof props.href === "string" && props.href.startsWith("mailto:")) {
    const now = branded(props.href);
    if (now !== props.href) set("href", now);
  }
  return out ?? props;
}
