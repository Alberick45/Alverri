import { LibraryPanel } from "./LibraryPanel";

export function LibraryPage() {
  return (
    <div className="page">
      <header className="page-header reveal">
        <div>
          <div className="page-kicker"><span className="kicker-dot" />Your notes and files</div>
          <h1 className="page-title">Library</h1>
          <p className="page-sub">Index local folders, search notes, and link files to topics or courses. Alverri reads only folders you add.</p>
        </div>
      </header>
      <LibraryPanel />
    </div>
  );
}
