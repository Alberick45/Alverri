import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";

export type Topic = { id: number; title: string; course_title: string | null };
const HUES = [255, 190, 25, 320, 145, 210, 45, 280];
const OTHER = "Research and other";

/** Courses as tiles; open one to choose a topic. */
export function TopicPicker({ topics }: { topics: Topic[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const courses = new Map<string, Topic[]>();
  for (const t of topics) {
    const key = t.course_title || OTHER;
    courses.set(key, [...(courses.get(key) || []), t]);
  }
  // your courses first, then everything else
  const ordered = [...courses].sort((a, b) => Number(a[0] === OTHER) - Number(b[0] === OTHER) || a[0].localeCompare(b[0]));
  const shown = (list: Topic[]) => list.filter((t) => t.title.toLowerCase().includes(find.toLowerCase()));

  return (
    <>
      <div className="empty-study">
        <img src="/helper.png" alt="" />
        <p>What shall we study?</p>
        <p className="empty-note">Open one of your courses, or press Ctrl K and type a name.</p>
      </div>
      <div className="course-tiles">
        {ordered.map(([name, list], i) => (
          <motion.button key={name} type="button" className={`course-tile${open === name ? " open" : ""}`} aria-expanded={open === name}
            style={{ ["--hue" as string]: HUES[i % HUES.length] }} onClick={() => { setOpen(open === name ? null : name); setFind(""); }}
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 16) * 0.035 }} whileHover={{ y: -5 }} whileTap={{ scale: 0.97 }}>
            <strong>{name}</strong>
            <span>{list.length} topic{list.length > 1 ? "s" : ""}</span>
          </motion.button>
        ))}
      </div>
      {open && (
        <motion.nav key={open} className="panel topic-chips" aria-label={`Topics in ${open}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <h3 className="panel-title">{open}</h3>
          {courses.get(open)!.length > 20 && <input className="input" type="search" aria-label={`Search ${open}`} placeholder="Search these topics..." value={find} onChange={(e) => setFind(e.target.value)} />}
          <div className="family">
            {shown(courses.get(open)!).slice(0, 80).map((t) => <Link key={t.id} className="course-chip" to={`/study?topicId=${t.id}`}>{t.title}</Link>)}
          </div>
        </motion.nav>
      )}
    </>
  );
}
