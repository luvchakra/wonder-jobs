import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { test, expect } from "@playwright/test";
import { MIGRATIONS } from "../src/server/migrations";

/** Our own and test accounts stay out of what the WonderApps portal reads (migration 0075). Only against the throwaway database; everything is undone at the end. */
test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""), "Needs the throwaway database.");

test("staff, test addresses, our own addresses and listed accounts are left out; a look-alike address still counts", async () => {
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
      create table wonderapps_dashboard.excluded_accounts (tenant_id text);
      create policy wonderapps_dashboard_read on wonderjobs.contact_messages for select to wonderapps_dashboard using (true);
      grant select (created_at) on wonderjobs.contact_messages to wonderapps_dashboard`);
    const sql = MIGRATIONS.find((m) => m.name === "0075_left_out_accounts.sql")!.sql;
    await pg.query(sql);
    await pg.query(sql); // safe to run again
    await pg.query("grant select on wonderapps_dashboard.new_members_by_source to wonderapps_dashboard");
    await pg.query("insert into wonderapps_dashboard.own_addresses values ('dev.one@made-up.dev'), ('dev.one+%@made-up.dev')");

    const add = async (email: string) => {
      const id = randomUUID();
      // A day of its own, so that accounts other tests made don't matter.
      await pg.query("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, '2001-01-01')", [id, email]);
      await pg.query("insert into wonderjobs.tenants (id) values ($1) on conflict do nothing", [id]);
      return id;
    };
    const real = await add("person@made-up.dev");
    const lookAlike = await add("devxone@made-up.dev");
    const ours = [await add("Dev.One@made-up.dev"), await add("dev.one+a@made-up.dev"), await add("t@example.com"), await add("t@shop.test")];
    const staff = await add("staff@made-up.dev");
    await pg.query("insert into wonderjobs.staff_accounts values ($1)", [staff]);
    const listed = await add("listed@made-up.dev");
    await pg.query("insert into wonderapps_dashboard.excluded_accounts (tenant_id) values ($1), (null)", [listed]);

    const company = async (id: string, members: string[]) => {
      await pg.query("insert into wonderjobs.hiring_orgs (id, name, created_by) values ($1, $1, $2)", [id, members[0]]);
      for (const m of members) await pg.query("insert into wonderjobs.hiring_members (org_id, tenant_id, role) values ($1, $2, 'owner')", [id, m]);
    };
    await company("left-out-ours", [staff, ours[0]]);
    await company("left-out-mixed", [staff, real]);

    const out = (await pg.query("select id from wonderapps_dashboard.left_out where id = any($1)", [[real, lookAlike, ...ours, staff, listed, "left-out-ours", "left-out-mixed"]])).rows.map((r) => r.id);
    expect(out.sort()).toEqual([...ours, staff, listed, "left-out-ours"].sort());
    expect((await pg.query("select 1 from wonderapps_dashboard.left_out where id is null")).rowCount).toBe(0);

    await pg.query(MIGRATIONS.find((m) => m.name === "0076_left_out_ids.sql")!.sql);
    const ids: string[] = (await pg.query("select wonderjobs.left_out_accounts() as ids")).rows[0].ids;
    expect(ids).toEqual(expect.arrayContaining([...ours, staff, listed]));
    for (const id of [real, lookAlike, "left-out-ours"]) expect(ids).not.toContain(id);

    const write = (email: string, tenant: string | null) =>
      pg.query("insert into wonderjobs.contact_messages (name, email, topic, message, tenant_id, created_at) values ('N', $1, 'general', 'Hello', $2, '2001-01-01')", [email, tenant]);
    await write("visitor@made-up.dev", null);
    await write("dev.one@made-up.dev", null);
    await write("staff@made-up.dev", null);
    await write("elsewhere@made-up.dev", listed);

    await pg.query("set local role wonderapps_dashboard");
    expect((await pg.query("select sum(members)::int as n from wonderapps_dashboard.new_members_by_source where day = '2001-01-01'")).rows[0].n).toBe(2);
    expect((await pg.query("select count(created_at)::int as n from wonderjobs.contact_messages where created_at < '2002-01-01'")).rows[0].n).toBe(1);
    // The addresses themselves stay private. Last, because it ends the transaction.
    await expect(pg.query("select * from wonderapps_dashboard.own_addresses")).rejects.toThrow(/permission denied/);
  } finally {
    await pg.query("rollback");
    await pg.end();
  }
});
