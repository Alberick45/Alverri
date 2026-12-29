import { fileHref } from "./MaterialView";
import type { Material } from "./types";

/** Which pages Alverri matched to this topic. Titles only, so it does not spoil recall. */
export function SourceList({ passages }: { passages: Material["passages"] }) {
  const pages = [...new Map(passages.map((p) => [`${p.resource_id}/${p.page_or_section}`, p])).values()];
  return (
    <section className="panel">
      <h3 className="panel-title">Pages for this topic</h3>
      {!passages.length ? <p className="panel-sub">No matching pages in your files yet.</p> : (
        <>
          <p className="panel-sub">{passages[0].linked ? "From your linked files." : "Found in your library, not linked to this topic."}</p>
          <ul className="note-list">
            {pages.map((p, i) => (
              <li key={i}><a href={fileHref(p)} target="_blank" rel="noreferrer">{p.title} · {p.page_or_section || "text"}</a></li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
