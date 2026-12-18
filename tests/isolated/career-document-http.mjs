// Run from repository root. Real Next server and Supabase client; synthetic Auth and REST.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const host = "127.0.0.1";
const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const delivered = "00000000-0000-4000-8000-000000000003";
const pending = "00000000-0000-4000-8000-000000000004";
const failed = "00000000-0000-4000-8000-000000000005";
const documentText = "Synthetic résumé\n<script>plain text</script>";
const auth = new Map([["Bearer fixture-A", owner], ["Bearer fixture-B", other]]);
const requests = [];
const api = createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url, "http://localhost");
  function reply(status, body) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  }
  if (req.method !== "GET") return reply(405, {});
  const member = auth.get(req.headers.authorization);
  if (!member) return reply(401, { message: "Invalid synthetic session" });
  if (pathname === "/auth/v1/user") return reply(200, { id: member, role: "authenticated" });
  if (pathname !== "/rest/v1/career_requests") return reply(404, {});
  requests.push({ member, params: Object.fromEntries(searchParams) });
  if (searchParams.get("id") === "eq." + failed) return reply(500, { message: "Internal fixture detail" });
  // Intentionally no backend RLS here. Verify the application's filters independently.
  const rows = [
    { customer_id: owner, id: delivered, status: "delivered" },
    { customer_id: owner, id: pending, status: "preparing" },
  ];
  const matches = rows.filter(row =>
    Object.entries(row).every(([key, value]) => !searchParams.has(key) || searchParams.get(key) === "eq." + value)
  );
  return reply(200, matches.map(() => ({ document_text: documentText })));
});

function cookie(token) {
  // Always claim owner in cookie data. Only /auth/v1/user may establish identity.
  const session = { access_token: token, refresh_token: "unused", expires_at: Math.floor(Date.now()/1000)+600, user: { id: owner } };
  return "sb-127-auth-token=base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
}

const dir = mkdtempSync(join(tmpdir(), "flow-document-"));
let server;
try {
  api.listen(0, host);
  await once(api, "listening");
  const env = {
    PATH: process.env.PATH, NEXT_TELEMETRY_DISABLED: "1", FLOW_CAREER_HISTORY: "enabled",
    NEXT_PUBLIC_SUPABASE_URL: "http://" + host + ":" + api.address().port,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture",
  };
  for (const path of [
    "app/(marketing)/careers/[id]/document/route.ts", "proxy.ts",
    "lib/supabase/middleware.ts", "lib/supabase/server.ts", "lib/database.types.ts", "lib/careers.ts",
    "package.json", "tsconfig.json",
  ]) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    copyFileSync(path, join(dir, path));
  }
  symlinkSync(resolve("node_modules"), join(dir, "node_modules"), "dir");
  const next = (...args) => spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), ...args], {
    cwd: dir, env, stdio: ["ignore", "pipe", "inherit"],
  });
  const build = next("build", "--webpack");
  build.stdout.pipe(process.stdout, { end: false });
  assert.equal((await once(build, "exit"))[0], 0);
  server = next("start", "--hostname", host, "--port", "0");
  const address = await new Promise((resolveAddress, reject) => {
    const timer = setTimeout(() => reject(Error("Next startup timeout")), 20000);
    let output = "";
    server.stdout.on("data", bytes => {
      output += bytes;
      const url = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (url && output.includes("Ready")) {
        clearTimeout(timer);
        resolveAddress(url);
      }
    });
    server.once("exit", () => { clearTimeout(timer); reject(Error("Next exited")); });
  });

  async function check(id, token, expected, method = "GET") {
    const r = await fetch(address + "/careers/" + id + "/document", {
      method, redirect: "manual", headers: token ? { cookie: cookie(token) } : {},
      signal: AbortSignal.timeout(6000),
    });
    assert.equal(r.status, expected, method + " " + id);
    assert.match(r.headers.get("cache-control"), /no-store/);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("content-disposition"), expected === 200 ? 'attachment; filename="FLOW-career.txt"' : null);
    if (expected === 200) assert.match(r.headers.get("content-type"), /^text\/plain; charset=utf-8$/i);
    assert.equal(await r.text(), expected === 200 && method === "GET" ? documentText : "");
  }
  await check(delivered, null, 404);
  await check(delivered, "invalid", 404);
  await check("not-a-uuid", "fixture-A", 404);
  assert.equal(requests.length, 0);
  await check(delivered, "fixture-A", 200);
  await check(delivered, "fixture-B", 404);
  await check(pending, "fixture-A", 404);
  await check(failed, "fixture-A", 404);
  await check(delivered, "fixture-A", 200, "HEAD");
  await check(delivered, "fixture-B", 404, "HEAD");
  assert.equal(requests.length, 6);
  for (const { member, params } of requests) {
    assert.equal(params.customer_id, "eq." + member);
    assert.equal(params.status, "eq.delivered");
    assert.equal(params.select, "document_text");
  }
  console.log("PASS: nine document HTTP checks, including isolated identities, HEAD and error handling");
} finally {
  if (server && server.exitCode === null && !server.signalCode) {
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  }
  api.close();
  api.closeAllConnections();
  rmSync(dir, { recursive: true, force: true });
}
