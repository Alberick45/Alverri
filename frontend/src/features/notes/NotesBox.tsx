import { useEffect, useState, type ClipboardEvent } from "react";
import { api, post } from "../../components/api";
import { asPage, clean, fromHtml } from "./paste";
import { NoteView } from "./NoteView";

type Note = { id: number; title: string; kind: "text" | "page"; body: string; created_at: string };

export function NotesBox({ topicId }: { topicId: number }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = () => api<Note[]>(`/api/notes/${topicId}`).then(setNotes).catch((e) => setErr(e.message));
  useEffect(() => { void load(); }, [topicId]);

  const page = asPage(body);

  function paste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const html = e.clipboardData.getData("text/html");
    const plain = e.clipboardData.getData("text/plain");
    // code is kept exactly as copied; formatted answers are converted so tables survive
    const text = asPage(plain) ? plain : html ? fromHtml(html) : clean(plain);
    e.preventDefault();
    const box = e.currentTarget;
    setBody(body.slice(0, box.selectionStart) + text + body.slice(box.selectionEnd));
  }

  async function save() {
    setErr(null);
    try {
      await post(`/api/notes/${topicId}`, { title, kind: page ? "page" : "text", body: page ?? body });
      setTitle(""); setBody(""); setPreview(false);
      await load();
    } catch (e) { setErr((e as Error).message); }
  }

  async function remove(note: Note) {
    if (!window.confirm(`Delete "${note.title}"?`)) return;
    await api(`/api/notes/item/${note.id}`, { method: "DELETE" }).catch((e) => setErr(e.message));
    await load();
  }

  return (
    <section className="panel">
      <h3 className="panel-title">Saved answers</h3>
      <p className="panel-sub">Paste what Claude, NotebookLM or another tool gave you. Tables and maths are kept. For something interactive, ask for "one self-contained HTML file" and paste its code.</p>
      {err && <p className="banner banner-error" role="alert">{err}</p>}
      <input className="input" aria-label="Title" placeholder="Title, for example Worked example" value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea className="input recall-input" aria-label="Pasted answer" placeholder="Paste here" value={body} onPaste={paste} onChange={(e) => setBody(e.target.value)} />
      <div className="rate-row">
        <button type="button" className="btn-primary" disabled={!body.trim()} onClick={save}>Save to this topic</button>
        {body.trim() && !page && <button type="button" className="btn-ghost" onClick={() => setPreview(!preview)}>{preview ? "Hide preview" : "Preview"}</button>}
        {page && <span>This is an interactive page.</span>}
      </div>
      {preview && !page && <NoteView kind="text" body={body} />}
      {notes.map((note, i) => (
        <details key={note.id} className="passage" open={i === 0}>
          <summary>{note.title} <small>{note.created_at.slice(0, 10)}</small></summary>
          <NoteView kind={note.kind} body={note.body} />
          <button type="button" className="btn-ghost" onClick={() => remove(note)}>Delete</button>
        </details>
      ))}
    </section>
  );
}
