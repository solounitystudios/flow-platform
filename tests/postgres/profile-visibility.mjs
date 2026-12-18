// Run in an isolated checkout with @electric-sql/pglite 0.3.14 available.
// No database URL or external connection. Synthetic rows only.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const sql = file => readFileSync(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
const helper = sql("20260818213134_harden_connections.sql")
  .match(/create or replace function public\.is_blocked_between[\s\S]*?\$\$;/)[0];
const policy = sql("20261217164500_profile_visibility.sql");
const db = new PGlite();
const ids = [1,2,3].map(n => "00000000-0000-0000-0000-00000000000" + n);
try {
  await db.exec(`
    create role viewer;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.subject',true),'')::uuid $$;
    create table profiles(id uuid primary key);
    create table connections(requester_id uuid, recipient_id uuid, status text);
    insert into profiles values ('${ids[0]}'), ('${ids[1]}'), ('${ids[2]}');
    insert into connections values ('${ids[0]}','${ids[1]}','blocked');
    ${helper}
    alter table profiles enable row level security;
    grant usage on schema auth to viewer;
    grant select on profiles to viewer;
    create policy profiles_public_read on profiles for select using (true);
  `);
  await db.exec(policy);
  await db.exec(policy);
  await db.exec("set role viewer");
  for (const [viewer, expected] of [[ids[0],[ids[0],ids[2]]],[ids[1],[ids[1],ids[2]]],[ids[2],ids],["",ids]]) {
    await db.query("select set_config('test.subject',$1,false)", [viewer]);
    const { rows } = await db.query("select id from profiles order by id");
    assert.deepEqual(rows.map(row => row.id), expected);
  }
  console.log("PASS: both block directions, self, unrelated and anonymous public reads");
} finally {
  await db.close();
}
