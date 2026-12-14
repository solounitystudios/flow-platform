"use client";
import { useActionState } from "react";
import { stageProspects, type ImportState } from "./import-action";
const initial: ImportState = { message: "", inserted: 0, skipped: 0, conflicts: 0, invalid: 0 };
export default function ProspectImportForm() {
  const [state, action, pending] = useActionState(stageProspects, initial);
  return (
    <section aria-label="Stage prospect identities" className="mt-6 rounded-xl border border-white/15 bg-white/5 p-4 sm:p-6">
      <h2 className="text-xl font-semibold">Stage prospect identities</h2>
      <p className="mt-2 text-sm text-slate-300">Upload a JSON array with up to 500 records containing id and organization. Only these two fields are staged; other fields in your source file are not imported. Keep the original file for the full CRM import. New records start in Research.</p>
      <form action={action} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="block min-w-0">
          <span className="block text-sm font-medium">Prospect JSON file (max 256 KiB)</span>
          <input name="prospects" type="file" accept=".json,application/json" required disabled={pending} className="mt-2 block max-w-full text-sm" />
        </label>
        <button disabled={pending} type="submit" className="rounded-lg bg-emerald-300 px-4 py-2 font-medium text-emerald-950 disabled:opacity-50">{pending ? "Checking…" : "Stage records"}</button>
      </form>
      {state.message && <div role="status" aria-live="polite" className="mt-4 text-sm">
        <p>{state.message}</p>
        <p className="mt-1 text-slate-300">Inserted: {state.inserted} · Skipped: {state.skipped} · Conflicts: {state.conflicts} · Invalid: {state.invalid}</p>
      </div>}
    </section>
  );
}
