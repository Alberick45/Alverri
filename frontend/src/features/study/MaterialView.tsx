import type { Material } from "./types";

/** Saved notes, matching passages and links for a topic, each with where it came from. */
type Passage = Material["passages"][number];

/** Link to the file; PDF viewers jump to the page. */
export function fileHref(p: Passage) {
  const page = /^Page (\d+)/.exec(p.page_or_section || "");
  return `/api/library/resources/${p.resource_id}/open${page ? `#page=${page[1]}` : ""}`;
}

export function MaterialView({ material }: { material: Material }) {
  const { notes, passages, links, research } = material;
  if (!notes.length && !passages.length && !links.length && !research.length) {
    return <p className="empty-note">Nothing saved for this topic yet. Link a file in Library, or bring notes in through Import conversations.</p>;
  }
  const unlinked = passages.length > 0 && !passages[0].linked;
  return (
    <div className="material">
      {notes.length > 0 && (
        <section>
          <h4 className="material-head">Your imported notes <span className="tag recall">from AI, unchecked</span></h4>
          <ul className="note-list">{notes.map((n) => <li key={n.id}>{n.text}</li>)}</ul>
        </section>
      )}
      {passages.length > 0 && (
        <section>
          <h4 className="material-head">{unlinked ? "Possibly related, from your library (not linked to this topic)" : "From your files"}</h4>
          {passages.map((p, i) => (
            <details key={i} className="passage" open={i === 0}>
              <summary>{p.title} · {p.page_or_section || "text"}</summary>
              <p>{p.text}</p>
              <a className="btn-ghost" href={fileHref(p)} target="_blank" rel="noreferrer">Open at this page</a>
            </details>
          ))}
        </section>
      )}
      {links.length > 0 && (
        <section>
          <h4 className="material-head">Links <span className="tag recall">unchecked</span></h4>
          <ul className="note-list">
            {links.map((l) => (
              <li key={l.id}>
                {/^https?:\/\//i.test(l.url) ? <a href={l.url} target="_blank" rel="noreferrer">{l.url}</a> : l.url}
                {l.why && ` — ${l.why}`}
              </li>
            ))}
          </ul>
        </section>
      )}
      {research.length > 0 && (
        <section>
          <h4 className="material-head">Research notes</h4>
          <ul className="note-list">{research.map((r) => <li key={r.id}>{[r.question, r.finding, r.source_text].filter(Boolean).join(" · ")}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
