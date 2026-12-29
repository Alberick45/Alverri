import { useEffect, useState } from "react";
import { api, post } from "../../components/api";

type Node = { path: string; name: string; folder_id: number | null; count: number; children: Node[]; files: { id: number; title: string }[] };
type Props = { version: unknown; busy: boolean; onChoose: (path: string) => void; onReindex: (id: number) => void; onRemove: (id: number, path: string) => void; onChange: () => Promise<unknown> };

/** Your folders as they sit on disk. Hiding keeps one out of Alverri's lists; the files are never touched. */
export function FolderTree(props: Props) {
  const [tree, setTree] = useState<{ roots: Node[]; hidden: string[] }>({ roots: [], hidden: [] });
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { api<{ roots: Node[]; hidden: string[] }>("/api/library/tree").then(setTree).catch((e) => setErr(e.message)); }, [props.version]);

  async function setHidden(path: string, hidden: boolean) {
    setErr(null);
    try { await post("/api/library/hidden", { path, hidden }); await props.onChange(); }
    catch (e) { setErr((e as Error).message); }
  }

  function row(node: Node, depth: number) {
    const isOpen = open[node.path] ?? depth === 0;
    return (
      <div key={node.path} className="folder-node">
        <div className="folder-row">
          <button type="button" className="folder-name" aria-expanded={isOpen} onClick={() => setOpen({ ...open, [node.path]: !isOpen })}>
            <span aria-hidden="true">{isOpen ? "▾" : "▸"}</span> {node.name} <small>{node.count} file{node.count === 1 ? "" : "s"}</small>
          </button>
          <div className="folder-actions">
            <button type="button" className="btn-ghost" onClick={() => props.onChoose(node.path)}>Choose files</button>
            {node.folder_id !== null && <button type="button" className="btn-ghost" disabled={props.busy} onClick={() => props.onReindex(node.folder_id!)}>Reindex</button>}
            <button type="button" className="btn-ghost" onClick={() => setHidden(node.path, true)}>Hide</button>
            {depth === 0 && node.folder_id !== null && <button type="button" className="btn-danger" onClick={() => props.onRemove(node.folder_id!, node.path)}>Remove</button>}
          </div>
        </div>
        {isOpen && (
          <div className="folder-inside">
            {node.children.map((c) => row(c, depth + 1))}
            {node.files.map((f) => <a key={f.id} className="folder-file" href={`/api/library/resources/${f.id}/open`} target="_blank" rel="noreferrer">{f.title}</a>)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="list-block">
      <div className="list-title">Folders</div>
      {err && <p className="banner banner-error" role="alert">{err}</p>}
      {tree.roots.length === 0 ? <p className="empty-note">{tree.hidden.length ? "All folders are hidden." : "No folders added yet."}</p> : tree.roots.map((n) => row(n, 0))}
      {tree.hidden.length > 0 && (
        <details className="add-card">
          <summary>Hidden folders ({tree.hidden.length})</summary>
          {tree.hidden.map((path) => (
            <div key={path} className="folder-row">
              <span className="folder-file">{path}</span>
              <button type="button" className="btn-ghost" onClick={() => setHidden(path, false)}>Show</button>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
