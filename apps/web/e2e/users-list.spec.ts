import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { test, expect } from "@playwright/test";
import { MIGRATIONS } from "../src/server/migrations";

/** The member list the WonderApps portal reads (migration 0077). Only against the throwaway database; everything is undone at the end. */
test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""), "Needs the throwaway database.");

test("one row per member who agreed to the notice, only for the portal's role; no under-18s, no test accounts, nothing we promised not to show", async () => {
  const pg = new Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await pg.connect();
  try {
    await pg.query("begin");
    // The portal's own schema and role, which test databases don't have.
    await pg.query(`
      create role wonderapps_dashboard nologin;
      grant wonderapps_dashboard to current_user;
      create schema wonderapps_dashboard;
      grant usage on schema wonderapps_dashboard, wonderjobs to wonderapps_dashboard;
      create table wonderapps_dashboard.excluded_accounts (tenant_id text)`);
    for (const name of ["0075_left_out_accounts.sql", "0077_users_list.sql", "0077_users_list.sql"]) await pg.query(MIGRATIONS.find((m) => m.name === name)!.sql);

    const agree = (id: string, purpose: string) => pg.query("insert into wonderjobs.consent_records (tenant_id, purpose, notice_version, granted) values ($1, $2, '2026-12-27', true)", [id, purpose]);
    const state = (id: string, store: string, doc: unknown) =>
      pg.query("insert into wonderjobs.app_state (tenant_id, store, state) values ($1, $2, $3) on conflict (tenant_id, store) do update set state = excluded.state", [id, store, JSON.stringify(doc)]);
    const add = async (email: string, purposes = ["age_confirmation", "privacy_notice"], providers = ["email"]) => {
      const id = randomUUID();
      await pg.query("insert into auth.users (id, email, email_confirmed_at, created_at, last_sign_in_at, raw_user_meta_data) values ($1, $2, now(), now(), '2001-01-01', $3)", [id, email, { full_name: providers.includes("google") ? "From Google" : "Made Up" }]);
      for (const p of providers)
        await pg.query("insert into auth.identities (provider_id, user_id, provider, identity_data) values ($1::text, $1::uuid, $2, $3)", [id, p, { sub: id, email, full_name: p === "google" ? "From Google" : "Made Up" }]);
      await pg.query("insert into wonderjobs.tenants (id, last_seen_at) values ($1, '2002-02-02') on conflict (id) do update set last_seen_at = excluded.last_seen_at", [id]);
      for (const p of purposes) await agree(id, p);
      return id;
    };
    const person = await add("person@made-up.dev");
    const paying = await add("paying@made-up.dev");
    const lapsed = await add("lapsed@made-up.dev");
    const minor = await add("minor@made-up.dev", ["age_confirmation", "guardian_consent", "privacy_notice"]);
    const notAsked = await add("not-asked@made-up.dev", []);
    const testAccount = await add("t@example.com");
    const googleOnly = await add("google-only@made-up.dev", undefined, ["google"]);
    const both = await add("both@made-up.dev", undefined, ["email", "google"]);
    const all = [person, paying, lapsed, googleOnly, both, minor, notAsked, testAccount];

    await pg.query("insert into wonderjobs.member_sources (tenant_id, source) values ($1, 'google')", [person]);
    await state(person, "wj.jobs", { state: { saved: { a: "2001-01-01", b: "2001-01-01" } } });
    await state(person, "wj.digest", { enabled: false });
    await pg.query("insert into wonderjobs.hiring_orgs (id, name, created_by) values ('users-list-org', 'Made Up Works', $1)", [person]);
    await pg.query("insert into wonderjobs.hiring_members (org_id, tenant_id, role) values ('users-list-org', $1, 'owner')", [person]);
    const pay = (id: string, end: string) =>
      pg.query("insert into wonderjobs.billing_subscriptions (provider, subscription_id, tenant_id, plan_ref, status, current_period_end, provider_updated_at) values ('razorpay', $1, $1, 'order:max', 'active', $2, '2001-01-01')", [id, end]);
    await pay(paying, "2999-01-01");
    await pay(lapsed, "2001-01-01");
    await pg.query("insert into wonderjobs.tenants (id) values ('__platform__') on conflict do nothing");
    await state("__platform__", "wj.suspensions", { people: { [lapsed]: { id: "s" } }, former: {} });

    await pg.query("set local role wonderapps_dashboard");
    const rows = (await pg.query("select * from wonderapps_dashboard.users_list where id = any($1)", [all])).rows;
    expect(rows.map((r) => r.id).sort()).toEqual([person, paying, lapsed, googleOnly, both].sort());
    const row = (id: string) => rows.find((r) => r.id === id)!;
    expect(Object.keys(row(person))).toEqual(["id", "name", "email", "joined_at", "last_seen_at", "sign_in_method", "source", "plan", "status", "details"]);
    expect(row(person)).toMatchObject({ name: "Made Up", email: "person@made-up.dev", plan: "Free", status: "Active", source: null });
    expect(row(person).last_seen_at.getUTCFullYear()).toBe(2002);
    // The whole list of labels: adding one is a decision about people's privacy, not a detail.
    expect(Object.keys(row(person).details).sort()).toEqual(
      ["Company", "Company jobs posted", "Company role", "Connections", "Email confirmed", "Items for sale", "Job applications", "Messages to our team", "Posts", "Privacy notice agreed", "Résumé files", "Saved jobs", "Weekly email"].sort(),
    );
    expect(row(person).details).toMatchObject({ "Saved jobs": 2, "Weekly email": false, Company: "Made Up Works", "Company role": "owner", "Email confirmed": true });
    // Nothing that came from Google.
    expect(row(googleOnly)).toMatchObject({ name: null, email: null, sign_in_method: "google", status: "Active" });
    expect(row(googleOnly).details).not.toHaveProperty("Email confirmed");
    expect(row(both)).toMatchObject({ name: "Made Up", email: "both@made-up.dev", sign_in_method: "email, google" });
    expect(row(paying).plan).toBe("Max");
    expect(row(lapsed)).toMatchObject({ plan: "Free", status: "Suspended" });

    for (const [role, sql] of [
      ["anon", "select 1 from wonderapps_dashboard.users_list"],
      ["authenticated", "select 1 from wonderapps_dashboard.users_list"],
      ["service_role", "select 1 from wonderapps_dashboard.users_list"],
      ["wonderapps_dashboard", "select 1 from auth.users"],
      ["wonderapps_dashboard", "select 1 from wonderjobs.consent_records"],
    ]) {
      await pg.query("savepoint s");
      await pg.query(`set local role ${role}`);
      await expect(pg.query(sql)).rejects.toThrow(/permission denied/);
      await pg.query("rollback to savepoint s");
    }
  } finally {
    await pg.query("rollback");
    await pg.end();
  }
});
