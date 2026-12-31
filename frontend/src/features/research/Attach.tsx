import { useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { post } from "../../components/api";
import type { PartProps } from "./types";

const LINK = /^https?:\/\/\S+$/i;

/** Put anything on the board: drop or choose files, paste a picture, or paste a link. */
export function Attach({ board, onChange, onError }: PartProps) {
  const [over, setOver] = useState(false);
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  async function add(files: File[]) {
    try {
      for (const file of files) {
        setNote(`Adding ${file.name}…`);
        const res = await fetch(`/api/research/${board.topic_id}/files?name=${encodeURIComponent(file.name)}`,
          { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || "That file could not be added. Restart Alverri and try again.");
      }
      if (files.length) { setNote(`Added ${files.length} file${files.length > 1 ? "s" : ""} to Findings.`); await onChange(); }
    } catch (e) { setNote(""); onError(e); }
  }
  async function addLink(url: string) {
    try {
      const u = new URL(url);
      await post(`/api/research/${board.topic_id}/sources`, { title: decodeURIComponent(u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/$/, "")), url });
      setLink(""); setNote("Link added to Sources."); await onChange();
    } catch (e) { onError(e); }
  }
  function drop(e: DragEvent) {
    e.preventDefault(); setOver(false);
    const url = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
    if (e.dataTransfer.files.length) void add(Array.from(e.dataTransfer.files));
    else if (LINK.test(url.trim())) void addLink(url.trim());
  }
  function paste(e: ClipboardEvent) {
    const files = Array.from(e.clipboardData.files);
    if (files.length) { e.preventDefault(); void add(files); }
  }

  return (
    <section className={`panel drop-zone${over ? " over" : ""}`} tabIndex={0} aria-label="Add pictures, files and links"
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} onPaste={paste}>
      <h3 className="panel-title">Add pictures, files and links</h3>
      <p className="panel-sub">Drop them here, or click this box and press Ctrl+V to paste a picture.</p>
      <div className="rate-row">
        <button type="button" className="btn-secondary" onClick={() => picker.current?.click()}>Choose files</button>
        <input ref={picker} type="file" multiple hidden onChange={(e) => { void add(Array.from(e.target.files || [])); e.target.value = ""; }} />
        <form className="link-add" onSubmit={(e) => { e.preventDefault(); if (LINK.test(link.trim())) void addLink(link.trim()); else setNote("A link starts with http:// or https://"); }}>
          <input className="input" aria-label="Link" placeholder="Paste a link" value={link} onChange={(e) => setLink(e.target.value)} />
          <button type="submit" className="btn-secondary" disabled={!link.trim()}>Add link</button>
        </form>
        {note && <span role="status">{note}</span>}
      </div>
    </section>
  );
}
