import type { Course, Topic } from "./types";

export type Filter = "all" | "research" | number;

const CHIPS = 5; // more courses than this go in a menu you can type into

export function inFilter(topic: Topic, filter: Filter) {
  if (filter === "all") return true;
  return filter === "research" ? topic.kind === "research" : topic.course_id === filter;
}

export function CourseFilter({ courses, topics, filter, onPick, onNewCourse }: { courses: Course[]; topics: Topic[]; filter: Filter; onPick: (filter: Filter) => void; onNewCourse: () => void }) {
  const count = (f: Filter) => topics.filter((t) => inFilter(t, f)).length;
  const bySize = [...courses].sort((a, b) => count(b.id) - count(a.id) || a.title.localeCompare(b.title));
  const chips = bySize.slice(0, CHIPS);
  const current = bySize.find((c) => c.id === filter);
  if (current && !chips.includes(current)) chips[chips.length - 1] = current;
  const rest = courses.filter((c) => !chips.includes(c)).sort((a, b) => a.title.localeCompare(b.title));
  const chip = (value: Filter, label: string) => (
    <button key={value} type="button" className={`course-chip ${filter === value ? "active" : ""}`} aria-pressed={filter === value} onClick={() => onPick(value)}>
      {label} <small>{count(value)}</small>
    </button>
  );
  return (
    <div className="tree-course-chips" role="group" aria-label="Show topics for">
      {chip("all", "All")}
      {chips.map((c) => chip(c.id, c.title))}
      {rest.length > 0 && (
        <select className="input course-more" aria-label="More courses" value="" onChange={(e) => onPick(Number(e.target.value))}>
          <option value="">More courses ({rest.length})</option>
          {rest.map((c) => <option key={c.id} value={c.id}>{c.title} ({count(c.id)})</option>)}
        </select>
      )}
      {chip("research", "Research")}
      <button type="button" className="course-chip ghost" onClick={onNewCourse}>+ Course</button>
    </div>
  );
}
