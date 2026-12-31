import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../../components/api";
import { FindingBody } from "./FindingBody";
import { useHighlight } from "./highlight";
import type { Finding, PartProps } from "./types";

type Props = PartProps & { findings: Finding[]; at: number; words?: string[]; onMove: (i: number) => void; onClose: () => void };

/** One finding at a comfortable width, with its contents beside it. It can also be edited here. */
export function Reader({ board, findings, at, words = [], onMove, onClose, onChange, onError }: Props) {
  const finding = findings[at];
  const body = useRef<HTMLDivElement>(null);
  const [contents, setContents] = useState<string[]>([]);
  const [edit, setEdit] = useState<{ text: string; source: string } | null>(null);
  const source = board.sources.find((s) => s.id === finding.source_id);
  const changed = !!edit && (edit.text !== finding.text || edit.source !== String(finding.source_id ?? ""));
  const leave = () => { if (!changed || window.confirm("Leave without saving your changes?")) onClose(); };
  useHighlight(body, words, `${finding.id} ${finding.text} ${!edit}`, true);

  useEffect(() => { setEdit(null); }, [finding.id]);
  useEffect(() => {
    if (edit) return;
    if (!words.length) body.current?.scrollTo(0, 0);
    setContents(Array.from(body.current?.querySelectorAll("h1,h2,h3,h4") || [], (h) => h.textContent || ""));
  }, [finding.id, finding.text, !edit]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") leave();
      if (edit) return; // the arrow keys belong to the text box
      if (e.key === "ArrowLeft" && at > 0) onMove(at - 1);
      if (e.key === "ArrowRight" && at < findings.length - 1) onMove(at + 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(`/api/research/findings/${finding.id}`, { method: "PUT", body: JSON.stringify({ text: edit!.text, source_id: edit!.source ? Number(edit!.source) : null }) });
      await onChange(); setEdit(null);
    } catch (x) { onError(x); onClose(); }
  }
  async function remove() {
    if (!window.confirm("Remove this finding? This cannot be undone.")) return;
    try { onClose(); await api(`/api/research/findings/${finding.id}`, { method: "DELETE" }); await onChange(); } catch (x) { onError(x); }
  }
  const jump = (i: number) => body.current?.querySelectorAll("h1,h2,h3,h4")[i]?.scrollIntoView({ behavior: "smooth", block: "start" });

  return createPortal(
    <div className="reader-back" onClick={leave}>
      <div className="reader" role="dialog" aria-modal="true" aria-label={finding.title} onClick={(e) => e.stopPropagation()}>
        <header className="reader-head">
          <div>
            <h2>{finding.title}</h2>
            <p>{finding.minutes} min read · {source ? source.title : "No source yet"}</p>
          </div>
          <div className="folder-actions">
            {!edit && <button type="button" className="btn-secondary" onClick={() => setEdit({ text: finding.text, source: String(finding.source_id ?? "") })}>Edit</button>}
            <button type="button" className="btn-secondary" onClick={leave} autoFocus>Close</button>
          </div>
        </header>
        {edit ? (
          <form className="reader-edit" onSubmit={save}>
            <textarea className="input" aria-label="Finding text" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} required />
            <label className="field"><span>Source</span><select className="input" value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })}><option value="">None yet</option>{board.sources.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
            <div className="rate-row">
              <button type="submit" className="btn-primary" disabled={!changed}>Save changes</button>
              <button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button>
            </div>
          </form>
        ) : (
          <div className={`reader-main${contents.length > 1 ? " with-contents" : ""}`}>
            {contents.length > 1 && <nav className="reader-contents" aria-label="Contents">{contents.map((c, i) => <button key={i} type="button" onClick={() => jump(i)}>{c}</button>)}</nav>}
            <div className="reader-body" ref={body}><FindingBody finding={finding} /></div>
          </div>
        )}
        {!edit && (
          <footer className="reader-foot">
            <button type="button" className="btn-secondary" disabled={at === 0} onClick={() => onMove(at - 1)}>← Previous</button>
            <span>{at + 1} of {findings.length}</span>
            <button type="button" className="btn-secondary" disabled={at === findings.length - 1} onClick={() => onMove(at + 1)}>Next →</button>
            <button type="button" className="btn-ghost reader-remove" onClick={remove}>Remove</button>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
