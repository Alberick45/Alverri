import { useState } from "react";
import { api } from "../../components/api";

type Restored = { safety_copy: string; preferences: Record<string, string> };

const send = <T,>(path: string, file: File) => api<T>(path, { method: "POST", body: file, headers: { "Content-Type": "application/zip" } });

/** Screen settings live in the browser, not the database, so they travel with the backup too. */
const preferences = () => Object.fromEntries(Object.entries({ ...localStorage }).filter(([key]) => key.startsWith("alverri.")));

export function BackupPage() {
  const [file, setFile] = useState<File | null>(null);
  const [created, setCreated] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function run(work: () => Promise<void>) {
    setBusy(true); setErr(null); setNote(null);
    try { await work(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  const download = () => run(async () => {
    const res = await fetch("/api/backup/export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preferences: preferences() }) });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    const name = res.headers.get("content-disposition")?.match(/filename="?([^";]+)/)?.[1] ?? "alverri-backup.zip";
    const url = URL.createObjectURL(await res.blob());
    const link = Object.assign(document.createElement("a"), { href: url, download: name });
    link.click();
    URL.revokeObjectURL(url);
    setNote(`Saved ${name} to your downloads.`);
  });

  const choose = (chosen: File | null) => run(async () => {
    setFile(null);
    if (!chosen) return;
    setCreated((await send<{ created: string }>("/api/backup/check", chosen)).created);
    setFile(chosen);
  });

  const restore = () => run(async () => {
    const r = await send<Restored>("/api/backup/restore", file!);
    Object.entries(r.preferences).forEach(([key, value]) => { if (key.startsWith("alverri.")) localStorage.setItem(key, value); });
    setFile(null);
    setNote(`Restored. What you had before is saved as ${r.safety_copy} in backend/data.`);
  });

  return (
    <div className="reveal">
      <h1 className="page-title">Backup & restore</h1>
      {err && <p className="banner banner-error" role="alert">{err}</p>}
      {note && <p className="banner" role="status">{note}</p>}

      <section className="panel" style={{ display: "grid", gap: 14, justifyItems: "start", marginTop: 18 }}>
        <h3 className="panel-title">Export all my data</h3>
        <p className="panel-sub">One zip with your courses, topics, study history, research, imports and settings. Your notes and PDF files are not in the zip: copy the backend/data/files folder too. Anyone who has the zip can read what is in it.</p>
        <button type="button" className="btn-primary" disabled={busy} onClick={download}>Export</button>
      </section>

      <section className="panel" style={{ display: "grid", gap: 14, justifyItems: "start", marginTop: 18 }}>
        <h3 className="panel-title">Restore from a backup</h3>
        <p className="panel-sub">This replaces everything in the app with what is in the file. It does not merge the two. A copy of what you have now is saved first.</p>
        <input type="file" accept=".zip" aria-label="Backup zip file" disabled={busy} onChange={(e) => { void choose(e.target.files?.[0] ?? null); e.target.value = ""; }} />
        {file && (
          <div className="rate-row">
            <span>{file.name}, made {created.replace("T", " at ")}</span>
            <button type="button" className="btn-danger" disabled={busy} onClick={restore}>Replace my data with this</button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setFile(null)}>Cancel</button>
          </div>
        )}
      </section>
      {busy && <p className="empty-note">Working...</p>}
    </div>
  );
}
