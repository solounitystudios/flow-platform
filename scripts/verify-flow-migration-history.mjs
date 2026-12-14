#!/usr/bin/env node
// Read-only migration manifest verifier. No network, no database writes.
// Usage: node scripts/verify-flow-migration-history.mjs [migration-directory]
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
const dir = resolve(process.argv[2] ?? "supabase/migrations");
const manifest = JSON.parse(readFileSync(new URL("../docs/splitproof/flow-migration-manifest.json", import.meta.url), "utf8"));
const files = readdirSync(dir).filter(n => /^\d{14}_.+\.sql$/.test(n));
const byVersion = new Map();
for (const file of files) {
  const version = file.slice(0,14);
  const list = byVersion.get(version) ?? [];
  list.push(file);
  byVersion.set(version,list);
}
let missing=0, mismatched=0, duplicates=0, exact=0;
for (const row of manifest.entries) {
  const matches = byVersion.get(row.version) ?? [];
  if (!matches.length) { console.log("MISSING",row.version,row.name); missing++; continue; }
  if (matches.length!==1) { console.log("DUPLICATE",row.version,matches.join(", ")); duplicates++; continue; }
  const bytes=readFileSync(resolve(dir,matches[0]));
  const hash=createHash("md5").update(bytes).digest("hex");
  if (hash!==row.md5) { console.log("REVIEW",matches[0],"content differs from recorded SQL (formatting may explain)"); mismatched++; }
  else exact++;
}
const known = new Set(manifest.entries.map(r=>r.version));
const extra=files.filter(f=>!known.has(f.slice(0,14)));
console.log(JSON.stringify({expected:manifest.entries.length,exact,missing,mismatched,duplicates,additional:extra},null,2));
if (missing||mismatched||duplicates||extra.length) process.exitCode=1;
