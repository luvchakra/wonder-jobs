"use client";
import { useEffect, useId, useState } from "react";
import dynamic from "next/dynamic";
import { Check, Ellipsis, Link2, Mail, Pencil, Users } from "lucide-react";
import { clock, type Course, type CourseLesson } from "@/domain/skills/courses";
import { MESSAGE_MAX, newShareCode, shareMessage, shareQuery, startOf } from "@/domain/skills/sharing";
import { Modal } from "@/components/common/Modal";
import { courseShare } from "@/components/skillup/share";
import { sharedLink } from "@/domain/growth/source";
import { track } from "@/lib/analytics";
import { getClientMode } from "@/lib/mode";
import { cn } from "@/lib/cn";
import { WhatsAppLogo } from "@/wonderworks/listing/ShareButton";

const PostSheet = dynamic(() => import("@/components/network/PostSheet").then((m) => m.PostSheet), { ssr: false });

const TILE = "flex flex-col items-center gap-1.5 rounded-[14px] px-1 py-2 text-center text-[12px] font-medium text-ink hover:bg-bg-soft";
const DISC = "flex size-14 items-center justify-center rounded-full text-white";

/**
 * Sharing a course or one lesson, laid out as The Ways Of Wise shares an episode (owner, 2026-12-23): a message to
 * change, the link apart under it, where the video starts, then WhatsApp first. The link names what is shared and
 * carries a random code; nothing on it says who sent it.
 */
export function ShareCourse({ course, lesson, at = 0, onClose }: { course: Course; lesson?: CourseLesson; /** The second the video is at. */ at?: number; onClose: () => void }) {
  const messageId = useId();
  const about = courseShare(course, lesson);
  const [code] = useState(newShareCode);
  const [text, setText] = useState(() => shareMessage(course, lesson));
  const [fromHere, setFromHere] = useState(false);
  const [copied, setCopied] = useState<"yes" | "no">();
  const [posting, setPosting] = useState(false);
  const moment = startOf(at, lesson);
  const link = sharedLink(`${window.location.origin}${about.url}${shareQuery(fromHere ? moment : 0, code)}`, about.noun);
  const whole = `${text.trim()}\n\n${link}`.trim();
  const subject = `${lesson ? `${lesson.title} · ` : ""}${course.title}`;
  const native = typeof navigator.share === "function";

  // A share counts once the sheet is open. The link works whether or not this is saved.
  const slug = course.slug;
  const part = lesson?.id;
  useEffect(() => {
    void fetch("/api/skill-up/shares", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: "share", code, course: slug, lesson: part }), keepalive: true }).catch(() => {});
  }, [code, slug, part]);
  const sent = (via: string) => track("listing_shared", { module: about.module, via });

  if (posting) return <PostSheet attach={{ page: about.url, title: about.title, module: about.module }} onClose={onClose} />;
  return (
    <Modal open onClose={onClose} title={`Share “${about.title}”`} size="sm">
      <div className="flex flex-col gap-3">
        <div className="relative">
          <label htmlFor={messageId} className="sr-only">
            Your message
          </label>
          <textarea id={messageId} value={text} maxLength={MESSAGE_MAX} rows={5} onChange={(e) => setText(e.target.value)} className="block w-full resize-none rounded-[14px] border border-line bg-surface p-3 pr-10 text-[16px] leading-snug text-ink outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100 sm:text-[15px]" />
          <Pencil className="pointer-events-none absolute right-3 top-3 size-4 text-ink-4" aria-hidden />
        </div>
        <p className="break-all rounded-[12px] bg-bg-soft px-3 py-2 text-[13px] text-ink-2">{link}</p>
        {moment > 0 && (
          <label className="flex min-h-11 items-center gap-2.5 text-[14px] text-ink">
            <input type="checkbox" checked={fromHere} onChange={(e) => setFromHere(e.target.checked)} className="size-5 accent-brand-600" /> Start at {clock(moment)}
          </label>
        )}
        <div className="grid grid-cols-4 gap-1">
          <a href={`https://wa.me/?text=${encodeURIComponent(whole)}`} target="_blank" rel="noopener noreferrer" className={TILE} onClick={() => sent("whatsapp")}>
            <span className={cn(DISC, "bg-[#25d366]")}>
              <WhatsAppLogo />
            </span>
            WhatsApp
          </a>
          {native ? (
            <button
              type="button"
              className={TILE}
              onClick={() => {
                sent("device");
                navigator.share({ title: subject, text: text.trim(), url: link }).catch(() => {});
              }}
            >
              <span className={cn(DISC, "bg-brand-600")}>
                <Ellipsis className="size-6" aria-hidden />
              </span>
              More apps
            </button>
          ) : (
            <a href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(whole)}`} className={TILE} onClick={() => sent("email")}>
              <span className={cn(DISC, "bg-brand-600")}>
                <Mail className="size-6" aria-hidden />
              </span>
              Email
            </a>
          )}
          <button
            type="button"
            className={TILE}
            onClick={async () => {
              sent("copy");
              setCopied(await navigator.clipboard.writeText(whole).then(() => "yes" as const, () => "no" as const));
            }}
          >
            <span className={cn(DISC, copied === "yes" ? "bg-success-600" : "bg-ink-3")}>{copied === "yes" ? <Check className="size-6" aria-hidden /> : <Link2 className="size-6" aria-hidden />}</span>
            Copy link
          </button>
          {getClientMode().mode === "user" && (
            <button type="button" className={TILE} onClick={() => setPosting(true)}>
              <span className={cn(DISC, "wj-gradient-bg")}>
                <Users className="size-6" aria-hidden />
              </span>
              My network
            </button>
          )}
        </div>
        <p role="status" className="min-h-5 text-center text-[13px] text-ink-3">
          {copied === "yes" ? "Message and link copied" : copied === "no" ? "Couldn't copy. Select the link above instead." : ""}
        </p>
      </div>
    </Modal>
  );
}
