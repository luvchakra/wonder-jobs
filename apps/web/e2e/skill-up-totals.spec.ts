import { Client } from "pg";
import { test, expect } from "@playwright/test";
import { NOTHING_LEARNED, type ListedCourse, type MemberLearning } from "../src/domain/skills/analytics";
import { skillUpTotals } from "../src/domain/skills/totals";
import { MIGRATIONS } from "../src/server/migrations";

/** Skill Up's totals as the WonderApps dashboard reads them (migration 0081). Only against the throwaway database; everything is undone at the end. */
test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""), "Needs the throwaway database.");

/** The columns the dashboard was built on, in their order, with their types. */
const COLUMNS = {
  skill_up_status: "updated_at timestamptz, recorded_from date",
  skill_up_periods: "days int4, span text, learners int4, came_back int4, opens int4, lessons_finished int4, minutes int4, tests int4, certificates int4, touch_pct numeric, audio_pct numeric",
  skill_up_days: "day date, learners int4, lessons_finished int4, minutes int4",
  skill_up_funnel: "step int4, label text, members int4",
  skill_up_courses: "slug text, title text, topic text, level text, format text, open bool, lessons int4, learners int4, finished int4, minutes int4, waiting int4, stopped int4, stop_lesson text, stop_count int4, exam_tried int4, exam_passed int4, certificates int4, ratings int4, stars numeric",
  skill_up_findings: "days int4, side text, place int4, text text, detail text",
  skill_up_topics: "topic text, interested int4, courses int4, requests int4",
  skill_up_wanted: "name text, members int4",
};
const NOW = new Date("2026-12-23T12:00:00Z");

/** The document the server would write, from its own code: every list in it has a row. */
function document() {
  const lessons = ["1.1", "1.2"].map((id) => ({ id, title: `L${id}`, goal: "", seconds: 60, file: id }));
  const course: ListedCourse = { slug: "a", title: "Course A", area: "Area", summary: "", level: "beginner", interests: ["ai"], skills: ["a skill"], status: "live", open: true, modules: [{ title: "M", lessons }] };
  const member: MemberLearning = { ...NOTHING_LEARNED, watched: ["a/1.1"], last: { a: { lesson: "1.2", at: "2026-12-01T00:00:00Z" } }, interests: ["ai"], saved: ["Falconry"], days: { "2026-12-22": { lessons: { "a/1.1": [1, 90, 1] }, touch: 30, audio: 0 } } };
  return skillUpTotals({ courses: [course], members: Array.from({ length: 5 }, () => member), accounts: 6, ratings: new Map([["a", { count: 3, average: 4.7 }]]), requests: ["ai", null], at: NOW });
}

test("eight views over one document: the agreed columns, nothing before the first run, read by the portal's role alone", async () => {
  const pg = new Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await pg.connect();
  const count = async (view: string) => (await pg.query(`select count(*)::int as n from wonderapps_dashboard.${view}`)).rows[0].n as number;
  try {
    await pg.query("begin");
    // The portal's own schema and role, which test databases don't have. As on the live one, it can't use ours.
    await pg.query(`
      create role wonderapps_dashboard nologin;
      grant wonderapps_dashboard to current_user;
      create schema wonderapps_dashboard;
      grant usage on schema wonderapps_dashboard to wonderapps_dashboard, anon, authenticated`);
    const sql = MIGRATIONS.find((m) => m.name === "0081_skill_up_totals.sql")!.sql;
    await pg.query(sql);
    await pg.query(sql); // safe to run again
    const views = Object.keys(COLUMNS);
    const listed = (await pg.query("select table_name, string_agg(column_name || ' ' || udt_name, ', ' order by ordinal_position) as columns from information_schema.columns where table_schema = 'wonderapps_dashboard' group by 1")).rows;
    expect(Object.fromEntries(listed.map((r) => [r.table_name, r.columns]))).toEqual(COLUMNS);

    await pg.query("delete from wonderjobs.app_state where tenant_id = '__platform__' and store = 'wj.skilluptotals'");
    for (const v of views) expect(await count(v)).toBe(0);

    const doc = document();
    await pg.query("insert into wonderjobs.tenants (id) values ('__platform__') on conflict do nothing");
    await pg.query("insert into wonderjobs.app_state (tenant_id, store, state) values ('__platform__', 'wj.skilluptotals', $1)", [JSON.stringify(doc)]);
    await pg.query("set local role wonderapps_dashboard");
    const rows = async (view: string) => (await pg.query(`select to_jsonb(v) as row from wonderapps_dashboard.${view} v`)).rows.map((r) => r.row);
    for (const [view, list] of [["skill_up_periods", doc.periods], ["skill_up_days", doc.by_day], ["skill_up_funnel", doc.funnel], ["skill_up_courses", doc.courses], ["skill_up_findings", doc.findings], ["skill_up_topics", doc.topics], ["skill_up_wanted", doc.wanted]] as const) {
      expect(list.length, view).toBeGreaterThan(0);
      expect(await rows(view), view).toEqual(list);
    }
    const status = await rows("skill_up_status");
    expect(status).toHaveLength(1);
    expect([new Date(status[0].updated_at).toISOString(), status[0].recorded_from]).toEqual([NOW.toISOString(), "2026-12-22"]);

    // The key Refresh asks with (migration 0082): made once, kept when run again.
    await pg.query("reset role");
    await pg.query("delete from wonderjobs.app_state where tenant_id = '__platform__' and store = 'wj.skillupask'");
    const ask = MIGRATIONS.find((m) => m.name === "0082_skill_up_ask.sql")!.sql;
    await pg.query(ask);
    const made = (await rows("skill_up_ask"))[0].key;
    expect(made).toMatch(/^[0-9a-f]{64}$/);
    await pg.query(ask);
    await pg.query("set local role wonderapps_dashboard");
    expect(await rows("skill_up_ask")).toEqual([{ key: made }]);
    views.push("skill_up_ask");

    // Nobody else reads the views, and this role reads nothing behind them.
    await pg.query("reset role");
    const readers = (await pg.query("select v, r from unnest($1::text[]) v, unnest(array['anon','authenticated','wonderapps_dashboard']) r where has_table_privilege(r, 'wonderapps_dashboard.' || v, 'select')", [views])).rows;
    expect(readers.map((r) => r.r)).toEqual(views.map(() => "wonderapps_dashboard"));
    expect((await pg.query("select has_table_privilege('wonderapps_dashboard', 'wonderjobs.app_state', 'select') as reads, has_table_privilege('wonderapps_dashboard', 'wonderapps_dashboard.skill_up_status', 'insert, update, delete') as writes")).rows[0]).toEqual({ reads: false, writes: false });
  } finally {
    await pg.query("rollback");
    await pg.end();
  }
});
