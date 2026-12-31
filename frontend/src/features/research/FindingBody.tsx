import { Markdown } from "../notes/NoteView";
import { fileUrl, isPicture, type Finding } from "./types";

/** The whole finding, with whatever file it carries. */
export function FindingBody({ finding }: { finding: Finding }) {
  const { file, shown } = finding;
  const src = fileUrl(file);
  const name = file.split("/").pop();
  return (
    <>
      {shown && <Markdown text={shown} />}
      {file && (
        <>
          {isPicture(file) ? <a href={src} target="_blank" rel="noreferrer"><img className="finding-media" src={src} alt={name} loading="lazy" /></a>
            : /\.(mp3|ogg|wav|m4a)$/i.test(file) ? <audio controls preload="none" src={src} aria-label={name} />
            : /\.(mp4|webm)$/i.test(file) ? <video className="finding-media" controls preload="metadata" src={src} aria-label={name} />
            : null}
          <p><a href={src} target="_blank" rel="noreferrer">{name}</a></p>
        </>
      )}
    </>
  );
}
