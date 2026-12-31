import { useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeHighlight from "rehype-highlight";
import "katex/dist/katex.min.css";

// "align" only works as a block of its own; "aligned" looks the same and works anywhere
const aligned = (text: string) => text.replace(/\\(begin|end)\{align\*?\}/g, "\\$1{aligned}").replace(/\\tag\*?\{[^}]*\}/g, "");

export function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath, remarkBreaks]} rehypePlugins={[rehypeKatex, rehypeHighlight]}
        components={{ a: ({ node: _, ...props }) => <a {...props} target="_blank" rel="noreferrer" /> }}>
        {/```/.test(text) ? text : aligned(text)}
      </ReactMarkdown>
    </div>
  );
}

// Pasted code may run its own buttons and animations, but cannot reach the network or this app.
const RULES = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; form-action 'none'";

function Page({ code }: { code: string }) {
  const [on, setOn] = useState(false);
  if (!on) return <button type="button" className="btn-secondary" onClick={() => setOn(true)}>Run this interactive page</button>;
  return <iframe className="note-page" title="Pasted interactive page" sandbox="allow-scripts" srcDoc={`<!doctype html><meta http-equiv="Content-Security-Policy" content="${RULES}">${code}`} />;
}

/** Headings and "Step 1" lines start a new card, so long answers can be revealed a part at a time. */
const parts = (text: string) => text.split(/\n(?=#{1,4} |\**Step \d)/).filter((p) => p.trim());

export function NoteView({ kind, body }: { kind: "text" | "page"; body: string }) {
  const [shown, setShown] = useState(0);
  if (kind === "page") return <Page code={body} />;
  const all = parts(body);
  return (
    <>
      {all.length > 1 && (
        <div className="rate-row">
          {shown === 0 ? <button type="button" className="btn-ghost" onClick={() => setShown(1)}>Reveal step by step</button> : (
            <>
              <button type="button" className="btn-secondary" disabled={shown === 1} onClick={() => setShown(shown - 1)}>Back</button>
              <button type="button" className="btn-primary" disabled={shown === all.length} onClick={() => setShown(shown + 1)}>Next</button>
              <span>{shown} of {all.length}</span>
              <button type="button" className="btn-ghost" onClick={() => setShown(0)}>Show all</button>
            </>
          )}
        </div>
      )}
      {shown === 0 ? <Markdown text={body} /> : all.slice(0, shown).map((part, i) => <div key={i} className="step-in"><Markdown text={part} /></div>)}
    </>
  );
}
