import { useEffect, useState } from "react";
import { post } from "../../components/api";
import type { Course, Topic } from "./types";

export type DrawerKind = "topic" | "link" | "course";

const HEADINGS: Record<DrawerKind, [string, string]> = {
  topic: ["Add a topic", "A topic can be school, personal, or research."],
  link: ["Link topics", "Make one topic a child of another."],
  course: ["Add a course", "Group topics by subject and credits."],
};

export function AddDrawer({ kind, courses, topics, parent, onClose, onSaved }: {
  kind: DrawerKind; courses: Course[]; topics: Topic[]; parent: number | null;
  onClose: () => void; onSaved: (message: string, topicId?: number) => void;
}) {
  const [title, setTitle] = useState("");
  const [credits, setCredits] = useState("3");
  const [topicKind, setTopicKind] = useState("school");
  const [courseId, setCourseId] = useState("");
  const [parentId, setParentId] = useState(parent ? String(parent) : "");
  const [childId, setChildId] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    try {
      if (kind === "course") { await post("/api/tree/courses", { title, credits: Number(credits) || 0 }); onSaved("Course added."); }
      else if (kind === "topic") {
        const t = await post<{ id: number }>("/api/tree/topics", { title, kind: topicKind, course_id: courseId ? Number(courseId) : null });
        onSaved("Topic added.", t.id);
      } else { await post("/api/tree/links", { parent_id: Number(parentId), child_id: Number(childId) }); onSaved("Topics linked."); }
    } catch (x) { setErr((x as Error).message); }
  }

  const pick = (label: string, value: string, set: (v: string) => void) => (
    <label className="field"><span>{label}</span>
      <select className="input" value={value} onChange={(e) => set(e.target.value)} required>
        <option value="">Choose...</option>
        {topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
      </select>
    </label>
  );

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label={HEADINGS[kind][0]} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="drawer-panel">
        <div className="drawer-head">
          <div><h3 className="panel-title">{HEADINGS[kind][0]}</h3><p className="panel-sub">{HEADINGS[kind][1]}</p></div>
          <button className="btn-danger" type="button" onClick={onClose}>Close</button>
        </div>
        {err && <p className="banner banner-error" role="alert">{err}</p>}
        <form className="form" onSubmit={submit}>
          {kind !== "link" && <label className="field"><span>Title</span><input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} required /></label>}
          {kind === "course" && <label className="field"><span>Credits</span><input className="input" type="number" min={0} step={0.5} value={credits} onChange={(e) => setCredits(e.target.value)} /></label>}
          {kind === "topic" && (
            <div className="field-row">
              <label className="field"><span>Kind</span><select className="input" value={topicKind} onChange={(e) => setTopicKind(e.target.value)}><option value="school">School</option><option value="personal">Personal</option><option value="research">Research</option></select></label>
              <label className="field"><span>Course (optional)</span><select className="input" value={courseId} onChange={(e) => setCourseId(e.target.value)}><option value="">No course</option>{courses.filter((c) => (c.status || "active") === "active").map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
            </div>
          )}
          {kind === "link" && <>{pick("Parent topic", parentId, setParentId)}{pick("Child topic", childId, setChildId)}</>}
          <button className="btn-primary" type="submit">{kind === "link" ? "Link parent → child" : "Add"}</button>
        </form>
      </aside>
    </div>
  );
}
