import { useState } from "react";
import { api, post } from "../../components/api";

/** Point Alverri at a folder of notes. It copies them; your folder is never changed. */
export function AddFolder() {
  const [path, setPath] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => setMsg((e as Error).message);
  const choose = () => post<{ path: string | null }>("/api/library/folders/pick").then((r) => { if (r.path) setPath(r.path); }).catch(fail);
  async function add() {
    setBusy(true); setMsg("Adding...");
    try {
      const folder = await api<{ id: number }>("/api/library/folders", { method: "POST", body: JSON.stringify({ path }) });
      await post(`/api/library/folders/${folder.id}/index/start`);
      setMsg("Added. Alverri is reading it in the background."); setPath("");
    } catch (e) { fail(e); }
    setBusy(false);
  }

  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Your notes folder</h3><p className="panel-sub">{msg || "Slides, PDFs and documents. They are copied into Alverri; your folder is not changed."}</p></div></div>
      <div className="rate-row">
        <button type="button" className="btn-secondary" onClick={choose}>Choose a folder</button>
        <input className="input" aria-label="Folder path" placeholder="or type its path" value={path} onChange={(e) => setPath(e.target.value)} />
        <button type="button" className="btn-primary" onClick={add} disabled={busy || !path.trim()}>Add it</button>
      </div>
    </section>
  );
}
