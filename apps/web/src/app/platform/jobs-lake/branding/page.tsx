"use client";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/common/Button";
import { Field, Input, Select, Switch, Textarea } from "@/components/common/Input";
import { ConfirmAction, LoadError, Loading, Note, PageTitle, Panel, adminFetch, useAdmin } from "@/components/jobslake/ui";
import { BRAND_FONTS, BRAND_MAX, brandColors, brandFile, BUILT_IN, cleanBrand, type BrandConfig, type BrandFile } from "@/domain/platform/brand";
import { brandPng } from "@/lib/brand/picture";

type Texts = "name" | "shortName" | "assistant" | "tagline" | "headline" | "description" | "contactEmail";
type Picture = "logo" | "logoDark" | "icon";
/** A picture as it will be saved: as it is (undefined), taken away (null), or a new one. */
type Pending = Partial<Record<Picture, { base64: string; url: string } | null>>;

const FILE_OF: Record<Picture, BrandFile> = { logo: "logo", logoDark: "logo-dark", icon: "icon" };

/** Admin → Settings → Branding: the product's name, wording, logo, colours and typeface, for everyone. */
export default function BrandingPage() {
  const { data, error, reload } = useAdmin<{ brand: BrandConfig }>("brand");
  return (
    <>
      <PageTitle title="Branding" subtitle="The name, logo and colours the whole app, its emails and its files use. Leave anything blank to keep the built-in one." />
      {error && <LoadError error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && <Editor key={data.brand.updatedAt ?? "built-in"} saved={data.brand} />}
    </>
  );
}

function Editor({ saved }: { saved: BrandConfig }) {
  const [draft, setDraft] = useState<BrandConfig>(saved);
  const [pictures, setPictures] = useState<Pending>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (key: keyof BrandConfig, value: unknown) => setDraft((d) => ({ ...d, [key]: value === "" ? undefined : value }));
  const changed = JSON.stringify(draft) !== JSON.stringify(saved) || Object.keys(pictures).length > 0;

  const put = async (fields: BrandConfig, sent: Partial<Record<Picture, string | null>>) => {
    // Words, colours and switches; the pictures go apart, and who saved it is the server's to say.
    const rest = Object.fromEntries(Object.entries(fields).filter(([k, v]) => k !== "updatedAt" && k !== "updatedBy" && typeof v !== "object"));
    const r = await adminFetch<{ brand: BrandConfig }>("brand", { method: "PUT", body: JSON.stringify({ fields: rest, pictures: sent }) });
    if (!r.ok) return r.error.message;
    // Everything on screen was drawn with the old branding.
    window.location.reload();
    return null;
  };
  const save = async () => {
    const email = draft.contactEmail?.trim();
    if (email && !cleanBrand({ contactEmail: email }).contactEmail && email.toLowerCase() !== BUILT_IN.contactEmail) return setProblem("That contact email doesn't look like an email address.");
    setBusy(true);
    setProblem(null);
    const failed = await put(draft, Object.fromEntries(Object.entries(pictures).map(([k, v]) => [k, v && v.base64])));
    if (failed) {
      setBusy(false);
      setProblem(failed);
    }
  };

  const shown = (p: Picture): string | null => {
    const next = pictures[p];
    if (next !== undefined) return next?.url ?? null;
    const now = saved[p];
    return now ? brandFile(FILE_OF[p], now.v) : null;
  };
  const text = (key: Texts, label: string, builtIn: string, hint: ReactNode) => <TextField key={key} label={label} hint={hint} max={BRAND_MAX[key]} builtIn={builtIn} value={draft[key] ?? ""} onChange={(v) => set(key, v)} long={key === "description"} />;
  const name = draft.name?.trim() || BUILT_IN.name;

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Preview draft={draft} name={name} logo={shown("logo")} logoDark={shown("logoDark")} icon={shown("icon")} />

      <Panel title="Name and wording">
        <div className="grid gap-4 sm:grid-cols-2">
          {text("name", "App name", BUILT_IN.name, "Replaces the name everywhere it appears.")}
          {text("shortName", "Name under the phone icon", name.slice(0, BRAND_MAX.shortName), "Phones cut long names. Blank uses the app name.")}
          {text("assistant", "Assistant's name", BUILT_IN.assistant, "As in “Ask Wonder” and “Apply with Wonder”.")}
          {text("contactEmail", "Contact email", BUILT_IN.contactEmail, "Shown where people are told to write to you.")}
          {text("tagline", "Tagline", BUILT_IN.tagline, "On each module's welcome card.")}
          {text("headline", "Headline", BUILT_IN.headline, "In the browser tab and on shared links, after the name.")}
          <div className="sm:col-span-2">{text("description", "Description", BUILT_IN.description, "What search engines and shared links say about the app.")}</div>
        </div>
      </Panel>

      <Panel title="Logo and icon">
        <div className="grid gap-5 sm:grid-cols-3">
          {(
            [
              ["logo", "Logo", "For light backgrounds and emails. A wide picture with a clear background works best."],
              ["logoDark", "Logo on dark", "For the sign-in page. Without it, the icon and name are shown."],
              ["icon", "Icon", "Square. The browser tab, the installed app, notifications and small spaces."],
            ] as const
          ).map(([key, label, hint]) => (
            <PictureField key={key} label={label} hint={hint} dark={key === "logoDark"} url={shown(key)} onPick={(p) => setPictures((x) => ({ ...x, [key]: p }))} onProblem={setProblem} kind={key === "icon" ? "icon" : "logo"} />
          ))}
        </div>
        <div className="mt-5 flex items-center gap-3 border-t border-line pt-4 text-[13px]">
          <Switch checked={!draft.plainEmails} onChange={(on) => set("plainEmails", on ? undefined : true)} label="Show the uploaded logo in emails" />
          <span>
            <span className="font-medium text-ink">Show the uploaded logo in emails</span>
            <span className="block text-[12px] text-ink-3">
              After changing it, send yourself a test from{" "}
              <Link href="/platform/jobs-lake/platform-keys" className="font-medium text-brand-600 hover:underline">
                Platform keys
              </Link>
              . If the mail app calls it suspicious, turn this off and emails show the name instead.
            </span>
          </span>
        </div>
      </Panel>

      <Panel title="Colours and typeface">
        <div className="grid gap-4 sm:grid-cols-2">
          <ColourField label="Main colour" hint="Buttons, links and highlights. Blank keeps each look's own colours." value={draft.main} onChange={(v) => set("main", v)} />
          <ColourField label="Second colour" hint="The other end of gradients. Blank takes a darker main colour." value={draft.second} onChange={(v) => set("second", v)} disabled={!draft.main} />
          <ColourField label="Accent colour" hint="The last touch in the third look's gradients." value={draft.accent} onChange={(v) => set("accent", v)} disabled={!draft.main} />
          <FontField value={draft.font} onChange={(v) => set("font", v)} />
        </div>
        <p className="mt-4 text-[12px] text-ink-3">A colour too light for white text is used in a darker shade, so buttons and links stay readable in all three looks.</p>
      </Panel>

      {problem && <Note tone="danger">Not saved: {problem}</Note>}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void save()} loading={busy} disabled={!changed}>
          Save for everyone
        </Button>
        {saved.updatedAt && (
          <ConfirmAction
            label="Go back to built-in"
            title="Go back to the built-in branding?"
            body="The name, wording, logo, icon, colours and typeface set here are removed for everyone."
            confirmLabel="Go back"
            variant="outline"
            size="md"
            onConfirm={() => put({}, { logo: null, logoDark: null, icon: null })}
          />
        )}
      </div>
      {saved.updatedBy && saved.updatedAt && (
        <p className="text-[12px] text-ink-3">
          Last saved by {saved.updatedBy}, {new Date(saved.updatedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.
        </p>
      )}
    </div>
  );
}

function TextField({ label, hint, value, builtIn, max, onChange, long }: { label: string; hint: ReactNode; value: string; builtIn: string; max: number; onChange: (v: string) => void; long?: boolean }) {
  const id = useId();
  // The placeholder is the built-in wording itself, so the renaming leaves it alone.
  const props = { id, value, maxLength: max, placeholder: builtIn, "data-as-written": "" };
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      {long ? <Textarea {...props} onChange={(e) => onChange(e.target.value)} /> : <Input {...props} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

function PictureField({ label, hint, url, dark, kind, onPick, onProblem }: { label: string; hint: string; url: string | null; dark?: boolean; kind: "logo" | "icon"; onPick: (p: { base64: string; url: string } | null) => void; onProblem: (p: string | null) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-medium text-ink-2">{label}</span>
      <div className={`flex h-24 items-center justify-center rounded-[12px] border border-line p-3 ${dark ? "bg-[#0f172a]" : "bg-surface-2"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture just picked, not a file of ours */}
        {url ? <img src={url} alt={`${label} now`} className="max-h-full max-w-full object-contain" /> : <span className={`text-[12px] ${dark ? "text-white/70" : "text-ink-3"}`}>Built-in</span>}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-[13px] font-medium">
        <label htmlFor={id} className="cursor-pointer text-brand-600 focus-within:underline hover:underline">
          {url ? "Replace" : "Upload"}
          <input
            id={id}
            type="file"
            accept="image/png,image/svg+xml,image/jpeg,image/webp"
            aria-label={`${url ? "Replace" : "Upload"} ${label.toLowerCase()}`}
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                onPick(await brandPng(file, kind));
                onProblem(null);
              } catch (err) {
                onProblem(err instanceof Error ? err.message : "That picture couldn't be read.");
              }
            }}
          />
        </label>
        {url && (
          <button type="button" className="text-ink-3 hover:text-ink hover:underline" onClick={() => onPick(null)} aria-label={`Remove ${label.toLowerCase()}`}>
            Remove
          </button>
        )}
      </div>
      <p className="text-xs text-ink-3">{hint}</p>
    </div>
  );
}

function ColourField({ label, hint, value, onChange, disabled }: { label: string; hint: string; value?: string; onChange: (v: string) => void; disabled?: boolean }) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`Pick the ${label.toLowerCase()}`} disabled={disabled} value={value ?? "#7c3aed"} onChange={(e) => onChange(e.target.value)} className={`size-11 shrink-0 cursor-pointer rounded-[10px] border border-line bg-surface p-1 disabled:opacity-40 ${value ? "" : "opacity-40"}`} />
        <Input
          id={id}
          value={typed ?? value ?? ""}
          disabled={disabled}
          placeholder="#rrggbb"
          maxLength={7}
          className="w-32 font-mono"
          onChange={(e) => {
            const v = e.target.value.trim().toLowerCase();
            const whole = /^#[0-9a-f]{6}$/.test(v);
            setTyped(whole || !v ? null : v);
            if (whole || !v) onChange(v);
          }}
          onBlur={() => setTyped(null)}
        />
        {value && (
          <Button size="sm" variant="ghost" onClick={() => onChange("")}>
            Clear
          </Button>
        )}
      </div>
    </Field>
  );
}

function FontField({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <Field label="Typeface" hint="Blank keeps each look's own." htmlFor={id}>
      <Select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">Each look&apos;s own</option>
        {Object.entries(BRAND_FONTS).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** The top of a page, a dark surface and the app icon, as they will look: drawn from the form, before anything is saved. */
function Preview({ draft, name, logo, logoDark, icon }: { draft: BrandConfig; name: string; logo: string | null; logoDark: string | null; icon: string | null }) {
  const c = brandColors(cleanBrand(draft));
  const colours = c ? ({ "--wj-brand-50": c.scale[50], "--wj-brand-500": c.scale[500], "--wj-brand-600": c.scale[600], "--wj-brand-700": c.scale[700], "--wj-gradient-brand": `linear-gradient(135deg, ${c.scale[500]}, ${c.second})` } as CSSProperties) : undefined;
  const mark = icon ?? "/brand/wonderstar-mark.svg";
  const builtIn = !logo && !icon && name === BUILT_IN.name;
  const lockup = (art: string | null, dark: boolean) => (
    // eslint-disable-next-line @next/next/no-img-element -- drawn at its own size, like the logo it previews
    art || builtIn ? <img src={art ?? `/brand/wonderstar-logo${dark ? "-white" : ""}.svg`} alt={name} data-as-written="" className="h-7 w-auto max-w-full object-contain" /> : (
      <span className="inline-flex min-w-0 items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={mark} alt="" className="h-7 w-auto" />
        <span data-as-written="" className={`truncate text-[20px] font-semibold tracking-tight ${dark ? "text-white" : "text-ink"}`}>
          {name}
        </span>
      </span>
    )
  );
  return (
    <Panel title="Preview">
      <div className="grid gap-3 sm:grid-cols-2" style={colours}>
        <div className="flex min-w-0 flex-col items-start gap-4 rounded-[14px] border border-line bg-surface p-4">
          {lockup(logo, false)}
          <div className="flex flex-wrap items-center gap-3">
            <span className="wj-gradient-bg inline-flex h-9 items-center rounded-full px-4 text-[13px] font-semibold text-white">Search</span>
            <span className="inline-flex h-7 items-center rounded-full bg-brand-50 px-3 text-[12px] font-medium text-brand-700">Strong match</span>
            <span className="text-[13px] font-medium text-brand-600">A link</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-col items-start justify-between gap-4 rounded-[14px] bg-[#0f172a] p-4">
          {lockup(logoDark, true)}
          <span className="flex min-w-0 items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mark} alt="" className="size-11 rounded-[11px] bg-white object-contain p-0.5" />
            <span data-as-written="" className="truncate text-[12px] text-white/85">
              {draft.shortName?.trim() || name}
            </span>
          </span>
        </div>
      </div>
    </Panel>
  );
}
