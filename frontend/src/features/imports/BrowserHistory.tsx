import { useEffect, useState } from "react";
import { api, post } from "../../components/api";
import { LinkReview, type Row, type Topic } from "./LinkReview";

type Profile = { id: string; browser: string; name: string };
type Result = { links: Omit<Row, "on">[]; read: number; left: { private: number; repeated: number; saved: number }; topics: Topic[] };
export function BrowserHistory() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [opts, setOpts] = useState({ days: 90, history: true, bookmarks: true, into: "research" });
  const [result, setResult] = useState<Result | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ error?: boolean; text: string } | null>(null);

  useEffect(() => {
    api<{ days: number; profiles: Profile[] }>("/api/browser/sources")
      .then((r) => { setProfiles(r.profiles); setOpts((o) => ({ ...o, days: r.days })); })
      .catch((e) => setMsg({ error: true, text: e.message }));
  }, []);

  async function run(work: () => Promise<void>) {
    setBusy(true); setMsg(null);
    try { await work(); } catch (e) { setMsg({ error: true, text: (e as Error).message }); } finally { setBusy(false); }
  }
  function show(r: Result) {
    setResult(r);
    setRows(r.links.map((l) => ({ ...l, on: false })));
  }
  const scan = () => run(async () => show(await post<Result>("/api/browser/scan", { profiles: chosen, ...opts })));
  const takeout = (file?: File) => file && run(async () => show(await api<Result>(`/api/browser/takeout?into=${opts.into}`, { method: "POST", body: file, headers: { "Content-Type": "application/octet-stream" } })));
  const save = () => run(async () => {
    const items = rows.filter((r) => r.on).map((r) => ({ url: r.url, title: r.title, topic_id: r.topic_id ?? 0 }));
    let saved = 0;
    for (let at = 0; at < items.length; at += 1000) saved += (await post<{ saved: number }>("/api/browser/save", { items: items.slice(at, at + 1000) })).saved;
    setRows((all) => all.filter((r) => !r.on));
    setMsg({ text: `Saved ${saved} links. Course links are under Links in the Study room; research links are on the Research board.` });
  });
  const ticked = rows.filter((r) => r.on).length;

  return (
    <section className="panel" aria-label="Browser history">
      <div className="panel-header">
        <div>
          <h3 className="panel-title">Browser history and bookmarks</h3>
          <p className="panel-sub">Sort links you already visited into your topics. It stays on this computer, and only what you tick is saved.</p>
        </div>
      </div>
      {msg && <div className={`banner ${msg.error ? "banner-error" : "banner-ok"}`} role="status">{msg.text}</div>}

      {profiles.length === 0 && <p className="empty-note">No Chrome, Edge or Brave profile was found on this computer.</p>}
      <div className="rate-row">
        {profiles.length > 1 && <button type="button" className="btn-ghost" onClick={() => setChosen(chosen.length === profiles.length ? [] : profiles.map((p) => p.id))}>{chosen.length === profiles.length ? "Untick all" : "Tick all profiles"}</button>}
        {profiles.map((p) => (
          <label key={p.id} className="check-line"><input type="checkbox" checked={chosen.includes(p.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, p.id] : chosen.filter((i) => i !== p.id))} /> {p.browser}: {p.name}</label>
        ))}
      </div>
      <div className="rate-row">
        <label className="check-line"><input type="checkbox" checked={opts.bookmarks} onChange={(e) => setOpts({ ...opts, bookmarks: e.target.checked })} /> Bookmarks</label>
        <label className="check-line"><input type="checkbox" checked={opts.history} onChange={(e) => setOpts({ ...opts, history: e.target.checked })} /> History from the last</label>
        <input className="input days" type="number" min={1} max={3650} aria-label="Days of history" value={opts.days} onChange={(e) => setOpts({ ...opts, days: Number(e.target.value) || 1 })} />
        <span>days</span>
        <button type="button" className="btn-primary" onClick={scan} disabled={busy || !chosen.length || !(opts.history || opts.bookmarks)}>{busy ? "Working..." : "Scan"}</button>
      </div>
      <label className="field"><span>File links into</span>
        <select className="input" value={opts.into} onChange={(e) => setOpts({ ...opts, into: e.target.value })}>
          <option value="research">Research topics only</option>
          <option value="all">Research and course topics</option>
        </select>
      </label>
      <label className="field"><span>Or a YouTube history file from Google Takeout (watch-history.json or .html)</span>
        <input type="file" accept=".json,.html" onChange={(e) => { takeout(e.target.files?.[0]); e.target.value = ""; }} />
      </label>

      {result && (
        <>
          <p className="panel-sub">Read {result.read} entries: {rows.length} different new links. Left out: {result.left.repeated} repeats, {result.left.private} private or sign-in pages, {result.left.saved} already saved. Nothing is ticked yet: go topic by topic, tick what is right and move what is not.</p>
          <LinkReview key={result.read} into={opts.into} rows={rows} topics={result.topics} setRows={setRows}
            onTopic={(t) => setResult((r) => r && { ...r, topics: [...r.topics, t] })} onError={(text) => setMsg({ error: true, text })} />
          <div className="rate-row">
            <button type="button" className="btn-primary" onClick={save} disabled={busy || !ticked}>Save {ticked} ticked links</button>
            <span className="panel-sub">Saved links drop out of the next scan, so you can do a few topics at a time.</span>
            <button type="button" className="btn-ghost" onClick={() => { setResult(null); setRows([]); }}>Discard</button>
          </div>
        </>
      )}
    </section>
  );
}
