export type Result = { kind: string; title: string; text: string; to?: string; href?: string };

/** What your own material says, each with a way to get there. */
export function Found({ results, onGo, onFollow }: { results: Result[]; onGo: (path: string) => void; onFollow: () => void }) {
  return (
    <>
      <p>Here is what you have on it:</p>
      {results.map((r, i) => {
        const inner = <><span className="found-kind">{r.kind}</span><b>{r.title}</b><small>{r.text}</small></>;
        return r.href
          ? <a key={i} className="found" href={r.href} target="_blank" rel="noreferrer" onClick={onFollow}>{inner}</a>
          : <button key={i} type="button" className="found" onClick={() => onGo(r.to!)}>{inner}</button>;
      })}
    </>
  );
}
