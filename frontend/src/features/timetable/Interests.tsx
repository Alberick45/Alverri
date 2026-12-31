import { useEffect, useState } from "react";
import { api, post } from "../../components/api";

type View = { waiting: { id: number; name: string }[]; active: string | null; finished: string[]; suggestion: { id: number; name: string; why: string } | null };

export function Interests({ onChanged }: { onChanged: () => void }) {
  const [view, setView] = useState<View>({ waiting: [], active: null, finished: [], suggestion: null });
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const show = (v: View) => { setView(v); setMsg(""); };
  const fail = (e: unknown) => setMsg((e as Error).message);
  useEffect(() => { api<View>("/api/life/interests").then(show).catch(fail); }, []);
  const changed = (v: View) => { show(v); onChanged(); };
  const add = () => post<View>("/api/life/interests", { text: name }).then((v) => { show(v); setName(""); }).catch(fail);
  const start = (id: number) => post<View>(`/api/life/interests/${id}/start`).then(changed).catch(fail);
  const stop = (finished: boolean) => post<View>(`/api/life/interests/stop?finished=${finished}`).then(changed).catch(fail);
  const ideas = () => api<{ prompt: string }>("/api/life/portfolio")
    .then((r) => navigator.clipboard.writeText(r.prompt)).then(() => setMsg("Prompt copied. Paste it into an AI chat.")).catch(fail);

  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Interests</h3><p className="panel-sub">Keep as many as you like. Work on one at a time until it works.</p></div></div>
      {msg && <p className="panel-sub" role="status">{msg}</p>}
      {view.active
        ? <div className="rate-row"><span>Now: <strong>{view.active}</strong></span>
            <button type="button" className="btn-primary" onClick={() => stop(true)}>It works, finished</button>
            <button type="button" className="btn-ghost" onClick={() => stop(false)}>Park it</button></div>
        : view.suggestion && <p>I suggest <strong>{view.suggestion.name}</strong> because {view.suggestion.why}. <button type="button" className="btn-secondary" onClick={() => start(view.suggestion!.id)}>Start it</button></p>}
      <ul className="note-list">
        {view.waiting.map((i) => (
          <li key={i.id}>{i.name}{" "}
            {!view.active && <button type="button" className="btn-ghost" onClick={() => start(i.id)}>Pick this</button>}
            <button type="button" className="btn-ghost" onClick={() => api<View>(`/api/life/interests/${i.id}`, { method: "DELETE" }).then(show).catch(fail)}>Remove</button>
          </li>
        ))}
      </ul>
      <div className="rate-row">
        <input className="input" aria-label="A new interest" placeholder="e.g. React, chess, French" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && add()} />
        <button type="button" className="btn-secondary" onClick={add} disabled={!name.trim()}>Add</button>
      </div>
      {view.finished.length > 0 && <p className="panel-sub">Finished: {view.finished.join(", ")}. <button type="button" className="btn-ghost" onClick={ideas}>Ideas to earn from these</button></p>}
    </section>
  );
}
