"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Eye, IdCard, Sparkles } from "lucide-react";
import { sharedLink } from "@/domain/growth/source";
import { LEVEL, SECTIONS, visibleTo, buildPortfolio, cleanDraft, defaultDraft, portfolioHash, slugProblem as slugRule, type PortfolioDraft } from "@/domain/portfolio/portfolio";
import { storyOutgrown } from "@/domain/portfolio/story";
import { portfolioApi, portfolioMessage, portfolioPath, type MyPortfolio, type PortfolioStatus } from "@/services/portfolio/client";
import { useCareerStore } from "@/store/career";
import { useUIStore } from "@/store/ui";
import { flushRemote } from "@/store/remoteStorage";
import { avatarUrl } from "@/lib/avatarUrl";
import { getClientMode } from "@/lib/mode";
import { ResumeImport } from "@/components/career/ResumeImport";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { EmptyState, PageLoading } from "@/components/common/States";
import { Modal } from "@/components/common/Modal";
import { SplitPane } from "@/components/common/SplitPane";
import { Tabs } from "@/components/common/Tabs";
import { toast } from "@/components/feedback/Toast";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";
import { ShareButton, type ShareBuild } from "@/wonderworks/listing/ShareButton";
import { ContentTab } from "./ContentTab";
import { DesignTab } from "./DesignTab";
import { asOf, FOR, leadsFor, PreviewDialog } from "./PreviewDialog";
import { Scaled } from "./Scaled";
import { SharingTab } from "./SharingTab";

type Tab = "design" | "content" | "sharing";
const TABS: { value: Tab; label: string }[] = [
  { value: "design", label: "Design" },
  { value: "content", label: "Content" },
  { value: "sharing", label: "Sharing" },
];
const SAVE_AFTER = 900;

/**
 * My portfolio (owner, 2026-12-23): pick a template, choose what's on the page and who sees each part, preview it as a
 * visitor, and publish. Choices are kept as they're made; the live page changes only on Publish.
 */
export function PortfolioEditor() {
  const [data, setData] = useState<MyPortfolio | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<PortfolioDraft | null>(null);
  const [status, setStatus] = useState<PortfolioStatus | null>(null);
  const [tab, setTab] = useState<Tab>("design");
  const [previewing, setPreviewing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [taken, setTaken] = useState("");
  const [unsaved, setUnsaved] = useState(false);
  const dna = useCareerStore((s) => s.dna);
  const updateDNA = useCareerStore((s) => s.updateDNA);
  const photoVersion = useUIStore((s) => s.photoVersion);

  const load = useCallback(async (keep: boolean) => {
    // Anything just changed in the Career Profile reaches the server first: the page is made from what it holds.
    await Promise.resolve(flushRemote(false)).catch(() => undefined);
    const d = await portfolioApi.mine();
    setData(d);
    setStatus(d.status);
    setDraft((old) => (keep && old ? old : d.draft));
  }, []);
  useEffect(() => {
    const start = Promise.resolve().then(() => load(false));
    start.catch((e) => {
      setError((e as Error).message);
      setData(null);
    });
  }, [load]);

  /* Saving: a moment after the last change, one at a time, always the newest. */
  const latest = useRef<PortfolioDraft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef<Promise<void>>(Promise.resolve());
  const save = useCallback((): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    saving.current = saving.current
      .catch(() => undefined)
      .then(async () => {
        const d = latest.current;
        if (!d) return;
        const r = await portfolioApi.save(d);
        if (latest.current === d) {
          latest.current = null;
          setUnsaved(false);
          setTaken(r.slugProblem);
        }
      });
    return saving.current;
  }, []);
  // What is on screen, for a change made after waiting for the server.
  const shown = useRef<PortfolioDraft | null>(null);
  useEffect(() => {
    shown.current = draft;
  }, [draft]);
  const change = useCallback(
    (patch: Partial<PortfolioDraft>) => {
      if (!shown.current) return;
      const next = { ...shown.current, ...patch };
      shown.current = next;
      latest.current = next;
      setDraft(next);
      if ("slug" in patch) setTaken("");
      setUnsaved(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void save().catch((e) => toast.error("Couldn't save your changes", (e as Error).message)), SAVE_AFTER);
    },
    [save],
  );
  // Leaving the page keeps the last change.
  useEffect(() => () => void (latest.current && save().catch(() => undefined)), [save]);
  // So does closing or reloading the tab, which can't wait for the save in turn.
  useEffect(() => {
    const leave = () => void (latest.current && portfolioApi.save(latest.current, true).catch(() => undefined));
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, []);

  const sources = data?.sources;
  // The same cleaning the server does, so both build (and hash) the same page.
  const [writing, setWriting] = useState(false);
  const clean = useMemo(() => (draft && sources ? cleanDraft(draft, defaultDraft(sources)) : null), [draft, sources]);
  const content = useMemo(() => (clean && sources ? buildPortfolio(clean, sources) : null), [clean, sources]);
  const hash = useMemo(() => (clean && content ? portfolioHash(content, clean) : ""), [clean, content]);

  const leads = useMemo(() => (content && clean && data ? leadsFor(content, asOf(clean.openTo), data.around) : undefined), [content, clean, data]);

  if (data === undefined) return <PageLoading />;
  if (!data || !draft || !sources || !content || !clean) return <EmptyState page icon={<IdCard className="size-6" aria-hidden />} title="Your portfolio couldn't be opened" body={error || "Try again in a moment."} action={{ label: "Back to My network", href: "/app/network" }} />;

  const mode = getClientMode();
  const photoSrc = sources.hasPhoto && mode.mode === "user" ? avatarUrl(mode.userId, photoVersion) : sources.hasPhoto ? "/api/avatar" : undefined;
  const live = !!status?.slug;
  const same = live && status.hash === hash;
  // Nothing to write from: no history in the Career Profile, and nothing added under Content either.
  const empty = !sources.items.experience?.length && !sources.items.education?.length && !sources.items.work?.length && !draft.work.length && !draft.achievements.length;
  const badSlug = slugRule(clean.slug) || taken;
  const problem = !content.name ? "Add your name to your Career Profile first." : !content.sections.length ? "There's nothing on the page yet. Add something under Content." : badSlug ? `Address: ${badSlug}` : "";
  const shared = { photoSrc, imageBase: portfolioApi.pictures };

  const build = (origin: string): ShareBuild => {
    const page = portfolioPath(status!.slug!);
    const url = sharedLink(`${origin}${page}`, "portfolio");
    // Only a page anyone may open goes into a post: its card would otherwise tell people about a page they can't open.
    return { url, message: portfolioMessage(content.name, content.headline, url), title: `${content.name}'s portfolio`, ...(status!.openTo === "public" ? { page } : {}) };
  };
  const publish = async () => {
    setBusy(true);
    try {
      if (latest.current || !status) {
        latest.current ??= draft;
        await save();
      }
      const r = await portfolioApi.publish(hash);
      setStatus(r.status);
      setPreviewing(false);
      setAsking(false);
      toast.success("Your portfolio is live", "Share it from the top of this page.");
    } catch (e) {
      toast.error("Not published", (e as Error).message);
      // The preview shows what the server has now, so the next press publishes what is on screen.
      await load(true).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };
  const unpublish = async () => {
    setBusy(true);
    try {
      await portfolioApi.unpublish();
      setStatus((s) => (s ? { ...s, slug: null, hash: null, publishedAt: null } : s));
      toast.info("Your page is off", "The link no longer opens. Your design and choices are kept.");
    } catch (e) {
      toast.error("Couldn't unpublish", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // The words are a draft like any other change: they show in the picture beside, nothing is published, and Undo brings the old ones back.
  const write = async () => {
    setWriting(true);
    try {
      latest.current ??= draft;
      await save();
      const { patch, without } = await portfolioApi.write();
      const before = Object.fromEntries(Object.keys(patch).map((k) => [k, draft[k as keyof PortfolioDraft]])) as Partial<PortfolioDraft>;
      change(patch);
      // Saved before it says it's ready: written words aren't lost to a reload.
      try {
        await save();
      } catch (e) {
        toast.error("Couldn't save your changes", (e as Error).message);
        return;
      }
      const note = without === "today" ? "You've had today's AI versions, so this one is put together from your own entries." : without ? "Put together from your own entries, without AI." : "Written by AI from your entries. Read it through before you publish.";
      toast.success(draft.story ? "Written again" : "Your page is ready", note, { label: "Undo", onClick: () => change(before) });
    } catch (e) {
      toast.error("Couldn't write your page", (e as Error).message);
    } finally {
      setWriting(false);
    }
  };
  const download = async (as: "pdf" | "docx") => {
    try {
      const { downloadPortfolio } = await import("@/services/portfolio/download");
      const level = clean.openTo === "public" ? LEVEL.public : clean.openTo === "network" ? LEVEL.network : LEVEL.connection;
      const { lettersLeftOut } = await downloadPortfolio(as, { content: visibleTo(content, level), ...shared, ...(live && status.openTo === "public" ? { url: `${window.location.origin}${portfolioPath(status.slug!)}` } : {}) });
      if (lettersLeftOut) toast.info("Some letters aren't in the PDF", "The PDF's lettering doesn't have them. The Word file has everything.");
    } catch {
      toast.error("Couldn't make the file", "Check your connection and try again.");
    }
  };
  const outgrown = storyOutgrown(clean);
  // Two buttons, side by side: look at it as a visitor, or publish it (owner, 2026-12-25).
  const buttons = (size?: "lg") => (
    <div className="flex gap-3">
      <Button size={size} variant="outline" className="flex-1" icon={<Eye className="size-4" aria-hidden />} onClick={() => setPreviewing(true)}>
        Preview
      </Button>
      {!same && (
        <Button size={size} className="flex-1" onClick={() => setAsking(true)}>
          {live ? "Publish changes" : "Publish"}
        </Button>
      )}
    </div>
  );
  const importer = (label: string) => (
    <ResumeImport
      current={dna}
      history={dna.history ?? {}}
      label={label}
      onApply={(patch) => {
        updateDNA(patch);
        load(true).catch((e) => toast.error("Couldn't refresh the page", (e as Error).message));
      }}
    />
  );

  return (
    <div className="mx-auto max-w-2xl pb-24 lg:max-w-none lg:pb-0">
      <PageHeader title="My portfolio" back={{ href: "/app/network/profile", label: "My network profile" }} description="A page about you, to share with anyone." />
      {status?.takenDown && <p className="mb-4 rounded-[12px] border border-line bg-surface p-3 text-[14px] text-danger-600">Your page was taken down after reports, so only you can open it. Write to us from Feedback / complaints if that&apos;s a mistake.</p>}
      <div className="mb-4 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2 text-[14px] text-ink-2">
        {live ? (
          <>
            <Link href={portfolioPath(status.slug!)} target="_blank" className="inline-flex min-h-10 min-w-0 items-center gap-1.5 font-semibold text-brand-600 hover:underline">
              <span className="truncate">/p/{status.slug}</span> <ExternalLink className="size-4 shrink-0" aria-hidden />
            </Link>
            <span>{same ? "Live" : "Live, with changes not published yet"}</span>
            <ShareButton label="Share my portfolio" text="Share" title="Share your portfolio" build={build} />
          </>
        ) : (
          <span>Not published. Only you can see this.</span>
        )}
        <span role="status" className="ml-auto text-[12.5px] text-ink-3">
          {unsaved ? "Saving…" : ""}
        </span>
      </div>

      {empty && (
        <Card className="mb-4">
          <h2 className="text-[16px] font-semibold text-ink">Start with your résumé</h2>
          <p className="mb-3 mt-1 text-[14px] text-ink-2">Upload it and choose what to keep. It fills your Career Profile, and this page with it.</p>
          {importer("Upload my résumé")}
        </Card>
      )}

      {!empty && (
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] border border-line bg-surface p-4">
          <div className="min-w-0 flex-1 basis-60 lg:flex-none lg:basis-auto">
            <p className="text-[15px] font-semibold text-ink">{draft.story ? (draft.story.by === "ai" ? "Words by AI, from your entries" : "Put together from your entries") : "Let WonderWorks write your page"}</p>
            <p className="text-[13px] text-ink-2">
              {outgrown.length
                ? `Written from ${outgrown.map((id) => SECTIONS.find((s) => s.id === id)?.label ?? id).join(", ")}, which not everyone can see now. Write it again.`
                : draft.story
                  ? "Edit any of it under Content."
                  : "AI turns your work, posts and courses into a one-page site. Nothing is published until you say so."}
            </p>
          </div>
          <Button variant={draft.story && !outgrown.length ? "outline" : "primary"} loading={writing} icon={<Sparkles className="size-4" aria-hidden />} onClick={() => void write()}>
            {draft.story ? "Write it again" : "Create my portfolio"}
          </Button>
        </div>
      )}

      {/* The sides are as wide as the person drags them (owner, 2026-12-26). */}
      <SplitPane
        name="wj-portfolio-split"
        label="Resize the settings and the page"
        left={
          <Card>
            <Tabs value={tab} onChange={setTab} items={TABS} label="Portfolio" variant="underline" className="mb-5" />
            {tab === "design" && <DesignTab draft={clean} sources={sources} change={change} {...shared} />}
            {tab === "content" && (
              <>
                <ContentTab draft={draft} sources={sources} change={change} />
                {!empty && <div className="mt-4 border-t border-line pt-4">{importer("Update from a newer résumé")}</div>}
                <p className="mt-3 text-[12.5px] text-ink-3">
                  To change what an entry says, edit your{" "}
                  <Link href="/app/career-dna" className="font-medium text-brand-600 hover:underline">
                    Career Profile
                  </Link>
                  . Your phone number and address never show.
                </p>
              </>
            )}
            {tab === "sharing" && <SharingTab draft={draft} sources={sources} status={status} slugProblem={badSlug} change={change} onUnpublish={unpublish} busy={busy} onDownload={download} />}
          </Card>
        }
        right={
          <div className="hidden lg:sticky lg:top-5 lg:block">
            <Scaled content={content} at={1100} scroll="Your page so far. Press Preview to see it as a visitor" className="h-[calc(100dvh-140px)] rounded-[16px] border border-line" {...leads} {...shared} />
            <div className="mt-3">{buttons()}</div>
          </div>
        }
      />
      <div className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 pr-16 md:static md:mt-4 md:pr-0 lg:hidden">
        {buttons("lg")}
      </div>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        size="sm"
        title={live ? "Publish your changes?" : "Publish your portfolio?"}
        footer={
          <>
            <Button variant="outline" onClick={() => setAsking(false)}>
              Not yet
            </Button>
            <Button onClick={publish} loading={busy} disabled={!!problem}>
              Publish
            </Button>
          </>
        }
      >
        <p className={problem ? "text-[14px] text-danger-600" : "text-[14px] text-ink-2"}>{problem || `It goes live for ${FOR[clean.openTo]} at /p/${clean.slug}.`}</p>
      </Modal>
      {previewing && <PreviewDialog around={data.around} content={content} draft={clean} live={same} problem={problem} busy={busy} onPublish={publish} onClose={() => setPreviewing(false)} {...shared} />}
    </div>
  );
}
