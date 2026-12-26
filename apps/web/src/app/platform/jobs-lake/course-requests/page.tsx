"use client";
import { useState } from "react";
import { REQUEST_STATUSES, requestFacts, statusLabel, type AdminRequest, type RequestStatus } from "@/domain/skills/courseRequests";
import { Button } from "@/components/common/Button";
import { Select } from "@/components/common/Input";
import { toast } from "@/components/feedback/Toast";
import { LoadError, Loading, PageTitle, Panel, adminFetch, num, useAdmin } from "@/components/jobslake/ui";
import { relativeTime } from "@/lib/format";

interface Data {
  rows: AdminRequest[];
  limit: number;
  courses: { slug: string; title: string }[];
}

/** Admin → Courses → Requests (owner, 2026-12-26): the courses members asked for. Where each stands is what the member sees on Request a course. */
export default function CourseRequestsPage() {
  const { data, error, reload } = useAdmin<Data>("course-requests");
  const [status, setStatus] = useState<RequestStatus>("new");
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const rows = data.rows.filter((r) => r.status === status);
  return (
    <>
      <PageTitle title="Course requests" subtitle="Courses members asked for in Skill Up. They see the status you set. Founding members' come first." />
      <Panel
        title={`${statusLabel(status)} (${num(rows.length)})`}
        action={
          <Select aria-label="Show" value={status} onChange={(e) => setStatus(e.target.value as RequestStatus)} className="w-40">
            {REQUEST_STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
        }
      >
        {rows.length === 0 ? (
          <p className="py-4 text-[13px] text-ink-3">{data.rows.length === 0 ? "Nobody has asked for a course yet." : "None here."}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {rows.map((r) => (
              <Request key={r.id} r={r} courses={data.courses} onDone={reload} />
            ))}
          </ul>
        )}
        {data.rows.length >= data.limit && <p className="mt-3 text-[12px] text-ink-3">Showing the latest {num(data.limit)} requests.</p>}
      </Panel>
    </>
  );
}

function Request({ r, courses, onDone }: { r: AdminRequest; courses: Data["courses"]; onDone: () => void }) {
  const [status, setStatus] = useState<RequestStatus>(r.status);
  const [course, setCourse] = useState(r.course ?? "");
  const [busy, setBusy] = useState(false);
  const facts = requestFacts(r);
  const changed = status !== r.status || (status === "added" && course !== (r.course ?? ""));

  async function save() {
    setBusy(true);
    const res = await adminFetch("course-requests", { method: "POST", body: JSON.stringify({ id: r.id, status, ...(status === "added" ? { course } : {}) }) });
    setBusy(false);
    if (!res.ok) return toast.error("Couldn't change it", res.error.message);
    onDone();
  }

  return (
    <li className="flex flex-col gap-1.5 py-3 text-[13px]">
      <p className="break-words text-[15px] font-semibold text-ink">{r.topic}</p>
      <p className="whitespace-pre-wrap break-words text-[14px] text-ink-2">{r.covers}</p>
      {facts.length > 0 && <p className="text-ink-2">{facts.join(" · ")}</p>}
      {r.similar.length > 0 && <p className="text-ink-3">Close to it today: {r.similar.join(", ")}</p>}
      <p className="break-words text-[12px] text-ink-3">
        {r.name}
        {r.email && ` · ${r.email}`} · {relativeTime(r.at)}
        {r.founding && " · Founding member"}
        {r.askedBy > 1 && ` · asked for by ${num(r.askedBy)} members`}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Select aria-label={`Status of ${r.topic}`} value={status} onChange={(e) => setStatus(e.target.value as RequestStatus)} className="w-40">
          {REQUEST_STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
        {status === "added" && (
          <Select aria-label="The course that answers it" value={course} onChange={(e) => setCourse(e.target.value)} className="w-64 max-w-full">
            <option value="">Choose the course</option>
            {courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.title}
              </option>
            ))}
          </Select>
        )}
        {changed && (
          <Button size="sm" loading={busy} disabled={status === "added" && !course} onClick={save}>
            Save
          </Button>
        )}
      </div>
    </li>
  );
}
