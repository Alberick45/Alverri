import { useState } from "react";
import { parseModel, type Model } from "../simplex/solve";

export const EXAMPLE = "Max Z = 100x1 + 80x2\n2x1 + 4x2 <= 80\n3x1 + x2 <= 60";

/** Type a linear programme; `check` can refuse one the tool cannot handle by throwing. */
type Props = { onModel: (model: Model | null) => void; check?: (model: Model) => void; found?: string | null };

export function ModelInput({ onModel, check, found }: Props) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);

  function start(source: string) {
    setText(source); setErr(null); onModel(null);
    try { const model = parseModel(source); check?.(model); onModel(model); }
    catch (e) { setErr((e as Error).message); }
  }

  return (
    <>
      <textarea className="input recall-input" aria-label="Your problem" placeholder={EXAMPLE} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="rate-row">
        <button type="button" className="btn-primary" disabled={!text.trim()} onClick={() => start(text)}>Walk me through it</button>
        {found && <button type="button" className="btn-secondary" onClick={() => start(found)}>Use the one from your notes</button>}
        <button type="button" className="btn-ghost" onClick={() => start(EXAMPLE)}>Try an example</button>
      </div>
      {err && <p className="banner banner-error" role="alert">{err}</p>}
    </>
  );
}
