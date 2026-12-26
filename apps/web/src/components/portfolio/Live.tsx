"use client";
import Link from "next/link";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Download, FileText, Heart, MessageCircle, Printer, Share2 } from "lucide-react";
import { sharedLink } from "@/domain/growth/source";
import type { PortfolioContent } from "@/domain/portfolio/portfolio";
import type { Talk } from "@/server/portfolio/talk";
import { call } from "@/wonderworks/api";
import { ShareSheet } from "@/wonderworks/listing/ShareButton";
import { portfolioMessage } from "@/services/portfolio/client";
import { toast } from "@/components/feedback/Toast";
import { relativeTime } from "@/lib/format";
import { closeMenu } from "./follow";
import css from "./portfolio.module.css";

interface Live {
  slug: string;
  talk: Talk;
  /** What they can do: act, or sign in first. */
  signedIn: boolean;
  /** Whether likes and comments are on. */
  open: boolean;
  act: (body: Record<string, unknown>, failed: string) => Promise<boolean>;
  busy: string;
  /** In the owner's preview: likes and comments are tried out on screen and sent nowhere. */
  practice: boolean;
}
const Ctx = createContext<Live | null>(null);

/** Holds what visitors said on a live page, for the bar at its foot and the comments under it. */
export function LivePortfolio({ slug, talk: first, signedIn, open, practice = false, children }: { practice?: boolean; slug: string; talk: Talk; signedIn: boolean; open: boolean; children: ReactNode }) {
  const [talk, setTalk] = useState(first);
  const [busy, setBusy] = useState("");
  const act = async (body: Record<string, unknown>, failed: string) => {
    if (practice) {
      setTalk((t) =>
        body.action === "like"
          ? { ...t, liked: !!body.on, likes: t.likes + (body.on ? 1 : -1) }
          : body.action === "comment"
            ? { ...t, comments: [...t.comments, { id: `try${t.comments.length}-${Date.now()}`, name: String(body.as), at: new Date().toISOString(), body: String(body.body).trim(), canDelete: true, mine: true }] }
            : { ...t, comments: t.comments.filter((c) => c.id !== body.id) },
      );
      return true;
    }
    setBusy(String(body.action));
    try {
      setTalk(await call<Talk>("/api/portfolio/talk", { body: { ...body, slug } }));
      return true;
    } catch (e) {
      toast.error(failed, (e as Error).message);
      return false;
    } finally {
      setBusy("");
    }
  };
  return (
    <Ctx.Provider value={{ slug, talk, signedIn, open, act, busy, practice }}>
      <div className={css.live} onClick={closeMenu}>{children}</div>
    </Ctx.Provider>
  );
}

const signIn = (slug: string, to: string) => `/sign-in?next=${encodeURIComponent(`/p/${slug}${to}`)}`;

/** Like, comment, share and download, always in reach. */
export function Dock({ name, headline, content, photoSrc, imageBase, forAll, unshared }: { name: string; headline: string; content: PortfolioContent; photoSrc?: string; imageBase: string; /** Anyone may open the page: a printed copy then leads back to it. */ forAll: boolean; /** Why it can't be shared yet, in the preview. */ unshared?: string }) {
  const live = useContext(Ctx)!;
  const { talk, act, busy, signedIn, slug, open } = live;
  const [menu, setMenu] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const save = async (as: "pdf" | "docx") => {
    setMenu(false);
    setSaving(true);
    try {
      const { downloadPortfolio } = await import("@/services/portfolio/download");
      const { lettersLeftOut } = await downloadPortfolio(as, { content, photoSrc, imageBase, ...(forAll ? { url: `${window.location.origin}/p/${slug}` } : {}) });
      if (lettersLeftOut) toast.info("Some letters aren't in the PDF", "The PDF's lettering doesn't have them. The Word file has everything.");
    } catch {
      toast.error("Couldn't make the file", "Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };
  const liked = (
    <>
      <Heart aria-hidden /> <span className={css.word}>{talk.liked ? "Liked" : "Like"}</span> {talk.likes > 0 && <span>{talk.likes}</span>}
    </>
  );
  return (
    <div className={css.dock} role="group" aria-label="This portfolio">
      {open &&
        (signedIn ? (
          <button type="button" aria-label={talk.liked ? `Unlike, ${talk.likes} likes` : `Like, ${talk.likes} likes`} aria-pressed={talk.liked} data-on={talk.liked ? "" : undefined} disabled={busy === "like"} onClick={() => void act({ action: "like", on: !talk.liked, confirmed: true }, "Couldn't save your like")}>
            {liked}
          </button>
        ) : (
          <Link href={signIn(slug, "")} aria-label={`Sign in to like, ${talk.likes} likes`}>
            {liked}
          </Link>
        ))}
      {open && (
        <a href="#comments" aria-label={`Comments, ${talk.comments.length}`}>
          <MessageCircle aria-hidden /> <span className={css.word}>Comment</span> {talk.comments.length > 0 && <span>{talk.comments.length}</span>}
        </a>
      )}
      <button type="button" aria-label="Share" onClick={() => (unshared ? toast.info("Not shared yet", unshared) : setSharing(true))}>
        <Share2 aria-hidden /> <span className={css.word}>Share</span>
      </button>
      {sharing && (
        <ShareSheet
          title={`Share ${name}'s portfolio`}
          description={forAll ? undefined : "Only people who may open this page can see it."}
          build={(origin) => {
            const url = sharedLink(`${origin}/p/${slug}`, "portfolio");
            return { url, message: portfolioMessage(name, headline, url), title: `${name}'s portfolio`, ...(forAll ? { page: `/p/${slug}` } : {}) };
          }}
          onClose={() => setSharing(false)}
        />
      )}
      <div className={css.downloads} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setMenu(false)} onKeyDown={(e) => e.key === "Escape" && setMenu(false)}>
        {menu && (
          <div>
            <button type="button" onClick={() => void save("pdf")}>
              <Printer aria-hidden /> PDF, to print
            </button>
            <button type="button" onClick={() => void save("docx")}>
              <FileText aria-hidden /> Word document
            </button>
          </div>
        )}
        <button type="button" aria-label="Download" aria-expanded={menu} disabled={saving} onClick={() => setMenu(!menu)}>
          <Download aria-hidden /> <span className={css.word}>{saving ? "Making it…" : "Download"}</span>
        </button>
      </div>
    </div>
  );
}

/** What visitors wrote, oldest first, and the box to write in. */
export function Comments({ as, mine }: { /** The name a comment goes out under. */ as: string; /** The viewer's own page. */ mine: boolean }) {
  const { talk, act, busy, signedIn, slug, practice } = useContext(Ctx)!;
  const [text, setText] = useState("");
  const [sure, setSure] = useState("");
  return (
    <div className={css.talkIn}>
      <h2 className={css.sectionTitle}>{talk.comments.length ? `Comments (${talk.comments.length})` : "Comments"}</h2>
      {signedIn ? (
        <form
          className={css.write}
          onSubmit={(e) => {
            e.preventDefault();
            void act({ action: "comment", body: text, as, confirmed: true }, "Couldn't post your comment").then((ok) => ok && setText(""));
          }}
        >
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder={mine ? "Reply to people here" : "What stood out to you?"} aria-label="Your comment" />
          <div>
            <p>{practice ? "Try it out: likes and comments here are only for you, and go when you close the preview." : as ? `Posted as ${as}. Everyone who can open this page sees it.` : "Add your name to your Career Profile to comment."}</p>
            <button type="submit" className={css.solid} disabled={!text.trim() || !as || busy === "comment"}>
              Post comment
            </button>
          </div>
        </form>
      ) : (
        <Link href={signIn(slug, "#comments")} className={css.solid}>
          Sign in to comment
        </Link>
      )}
      {talk.comments.length > 0 && (
        <ul className={css.said}>
          {talk.comments.map((c) => (
            <li key={c.id}>
              <div className={css.who2}>
                <b>{c.name}</b>
                <time dateTime={c.at} suppressHydrationWarning>{relativeTime(c.at)}</time>
                {c.canDelete ? (
                  <button type="button" className={css.quiet} disabled={!!busy} onClick={() => (sure === c.id ? void act({ action: "remove", id: c.id }, "Couldn't remove it") : setSure(c.id))}>
                    {sure === c.id ? "Remove for good?" : "Remove"}
                  </button>
                ) : signedIn ? (
                  <button type="button" className={css.quiet} disabled={!!busy} onClick={() => (sure === c.id ? void act({ action: "report", id: c.id, reason: "" }, "Couldn't send the report").then((ok) => ok && toast.success("Reported", "You won't see it again. Our team reviews reports.")) : setSure(c.id))}>
                    {sure === c.id ? "Report it?" : "Report"}
                  </button>
                ) : null}
              </div>
              <p>{c.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
