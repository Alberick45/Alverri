import { fileUrl, isPicture, type Board } from "./types";

/** Every picture on this topic: ones you added, ones inside findings, and ones from your sources. */
export function Gallery({ board }: { board: Board }) {
  const pictures = [
    ...board.findings.filter((f) => f.file && isPicture(f.file)).map((f) => ({ src: fileUrl(f.file), name: f.file.split("/").pop()! })),
    ...board.findings.flatMap((f) => [...f.shown.matchAll(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => ({ src: m[2], name: m[1] || f.title }))),
    ...board.sources.filter((s) => s.preview?.image).map((s) => ({ src: fileUrl(s.preview!.image), name: s.preview!.title || s.title })),
  ];
  if (!pictures.length) return <p className="empty-note">No pictures yet. Drop or paste one on the Findings tab, or press "Get titles and pictures" on the Sources tab.</p>;
  return (
    <div className="gallery">
      {pictures.map((p, i) => (
        <figure key={i}>
          <a href={p.src} target="_blank" rel="noreferrer"><img src={p.src} alt={p.name} loading="lazy" /></a>
          <figcaption>{p.name}</figcaption>
        </figure>
      ))}
    </div>
  );
}
