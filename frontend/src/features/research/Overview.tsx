import { useState } from "react";
import { motion } from "motion/react";

export type ResearchTopic = { id: number; title: string; sources?: number; findings?: number };

/** Everything you are researching, or have saved research on. */
export function Overview({ topics, onOpen }: { topics: ResearchTopic[]; onOpen: (id: number) => void }) {
  const [filter, setFilter] = useState("");
  const shown = topics.filter((t) => t.title.toLowerCase().includes(filter.trim().toLowerCase()))
    .sort((a, b) => (b.sources || 0) + (b.findings || 0) - (a.sources || 0) - (a.findings || 0));
  const total = (key: "sources" | "findings") => topics.reduce((n, t) => n + (t[key] || 0), 0);

  return (
    <>
      <div className="overview-bar">
        <p>{topics.length} research topic{topics.length === 1 ? "" : "s"} · {total("sources")} sources · {total("findings")} findings</p>
        <input className="input" aria-label="Find a research topic" placeholder="Find a research topic" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
      {!topics.length && <p className="empty-note">Nothing yet. Start a topic above, or import from your old app.</p>}
      <div className="course-tiles">
        {shown.map((t, i) => (
          <motion.button key={t.id} type="button" className="course-tile" style={{ ["--hue" as string]: (210 + i * 37) % 360 }} onClick={() => onOpen(t.id)}
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 20) * 0.025 }} whileHover={{ y: -4 }}>
            <strong>{t.title}</strong>
            <span>{t.sources || 0} sources · {t.findings || 0} findings</span>
          </motion.button>
        ))}
      </div>
    </>
  );
}
