"use client";
import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Mail, Send, Sparkles, Target } from "lucide-react";
import { ScrollReveal } from "@/components/common/ScrollReveal";
import { Button } from "@/components/common/Button";
import { Input, Textarea, Field, Select } from "@/components/common/Input";

const TOPICS = [
  { value: "general", label: "General question" },
  { value: "support", label: "I need help with my account" },
  { value: "feedback", label: "Feedback or a feature request" },
  { value: "partnership", label: "Partnership or job source" },
  { value: "press", label: "Press" },
  { value: "privacy", label: "Privacy request (access, correction, erasure, grievance)" },
  { value: "security", label: "Report a security issue" },
];

/** The contact form, on /contact. */
export function ContactSection() {
  const [form, setForm] = useState({ name: "", email: "", topic: "general", message: "", company: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | { stored: boolean }>(null);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...form, page: location.pathname }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; stored?: boolean };
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setDone({ stored: data.stored !== false });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="contact" className="bg-white py-20 md:py-28" aria-labelledby="contact-title">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr]">
        <ScrollReveal>
          <p className="wj-eyebrow text-brand-700">Contact us</p>
          <h2 id="contact-title" className="mt-3 text-h2 font-semibold text-ink">
            Talk to a <span className="wj-gradient-text">human.</span>
          </h2>
          <p className="mt-4 text-[16px] text-ink-2">Questions, feedback, a job source we should add, or something that isn&apos;t working. Messages land with the team and we reply by email.</p>
          <ul className="mt-8 space-y-4 text-[14.5px] text-ink-2">
            {[
              { icon: Sparkles, t: "Already using WonderWorks?", s: "Sign in and open Get Help in your avatar menu — the guide answers most questions instantly.", href: "/sign-in?next=%2Fhelp", cta: "Sign in for help" },
              { icon: Target, t: "Something not working?", s: "Say which page and what you expected; a screenshot helps.", href: null, cta: null },
              { icon: Mail, t: "Typical reply time", s: "Within two working days.", href: null, cta: null },
            ].map((r) => (
              <li key={r.t} className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-brand-50 text-brand-600">
                  <r.icon className="size-4" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold text-ink">{r.t}</span>
                  <span className="block text-ink-3">{r.s}</span>
                  {r.href && (
                    <a href={r.href} className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-600 hover:underline">
                      {r.cta} <ArrowRight className="size-3.5" aria-hidden />
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </ScrollReveal>
        <ScrollReveal delay={100}>
          {done ? (
            <div role="status" className="rounded-[24px] border border-line bg-surface-2 p-8">
              <p className="flex items-center gap-2 text-[18px] font-semibold text-ink">
                <CheckCircle2 className="size-5 text-success-600" aria-hidden /> {done.stored ? "Message received" : "Message noted"}
              </p>
              <p className="mt-2 text-[14.5px] text-ink-2">
                {done.stored ? `Thanks, ${form.name.trim()}. We'll reply to ${form.email.trim()} within two working days.` : "This deployment has no database connected, so the message was logged on the server instead of stored. The operator can see it in the server logs."}
              </p>
              <button type="button" onClick={() => setDone(null)} className="mt-4 text-[13px] font-semibold text-brand-600 hover:underline">
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="rounded-[24px] border border-line bg-surface-2 p-6 md:p-8" noValidate aria-label="Contact form">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Your name" htmlFor="contact-name" required>
                  <Input id="contact-name" name="name" autoComplete="name" value={form.name} onChange={set("name")} required maxLength={120} placeholder="Priya Sharma" />
                </Field>
                <Field label="Email" htmlFor="contact-email" required>
                  <Input id="contact-email" name="email" type="email" inputMode="email" autoComplete="email" value={form.email} onChange={set("email")} required maxLength={200} placeholder="you@example.com" />
                </Field>
              </div>
              <Field label="Topic" htmlFor="contact-topic" className="mt-4">
                <Select id="contact-topic" name="topic" value={form.topic} onChange={set("topic")}>
                  {TOPICS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Message" htmlFor="contact-message" className="mt-4" required hint="At least 10 characters.">
                <Textarea id="contact-message" name="message" value={form.message} onChange={set("message")} required minLength={10} maxLength={4000} rows={5} placeholder="Tell us what's on your mind…" />
              </Field>
              {/* Honeypot: hidden from people, tempting for bots. */}
              <div className="wj-sr-only" aria-hidden>
                <label htmlFor="contact-company">Company</label>
                <input id="contact-company" name="company" tabIndex={-1} autoComplete="off" value={form.company} onChange={set("company")} />
              </div>
              {error && (
                <p role="alert" className="mt-4 rounded-[12px] bg-danger-100/60 px-3 py-2 text-[13px] text-danger-600">
                  {error}
                </p>
              )}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12px] text-ink-4">
                  By sending, you agree to our{" "}
                  <a href="/privacy" className="underline hover:text-ink">
                    privacy policy
                  </a>
                  .
                </p>
                <Button type="submit" size="lg" loading={busy} disabled={busy || form.name.trim().length < 2 || !form.email.includes("@") || form.message.trim().length < 10} className="rounded-full" iconRight={<Send className="size-4" aria-hidden />}>
                  Send message
                </Button>
              </div>
            </form>
          )}
        </ScrollReveal>
      </div>
    </section>
  );
}
