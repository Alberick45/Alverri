import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { startFocus } from "../../components/FocusTimer";

export type Activity = { id: number; type: string; topic_id: number | null; topic_title?: string | null; minutes: number; reason: string; status: string; date: string; picked?: number };

const typeLabel: Record<string, string> = { learn: "Learn", recall: "Recall", research: "Research", practice: "Practice", do: "Do" };

export function PlanList({ items, open, quiet, onDone, onRemove }: { quiet?: boolean; open?: boolean; items: Activity[]; onDone: (id: number, at: DOMRect) => void; onRemove: (id: number) => void }) {
  if (!items.length && quiet) return null;
  if (!items.length) {
    return (
      <div className="empty-plan">
        <img src="/helper.png" alt="" />
        <div>
          <div className="activity-title">No plan yet</div>
          <p className="activity-reason">Add some topics in the Knowledge tree, then press Reshuffle.</p>
        </div>
      </div>
    );
  }
  return (
    <ul className="activity-list">
      <AnimatePresence initial>
        {items.map((a, i) => {
          const done = a.status === "done";
          const title = a.topic_title || "Your own plan";
          return (
            <motion.li key={a.id} layout className={`activity type-${a.type}${done ? " is-done" : ""}`}
              initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }} transition={{ delay: i * 0.05 }}>
              <button type="button" className="tick" disabled={done} aria-label={done ? `${title} is done` : `Mark ${title} done`}
                onClick={(e) => onDone(a.id, e.currentTarget.getBoundingClientRect())}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <motion.path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
                    initial={false} animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }} />
                </svg>
              </button>
              <div className="activity-main">
                <div className="activity-head">
                  <span className="activity-title">{title}</span>
                  <span className={`tag ${a.type === "do" ? "learn" : a.type}`}>{typeLabel[a.type] || a.type}</span>
                  <span className="activity-time">{a.minutes} min</span>
                </div>
                <p className="activity-reason">{a.reason}</p>
              </div>
              {!done && (
                <div className="activity-actions">
                  <button type="button" className="btn-secondary" onClick={() => startFocus({ id: a.id, title: a.topic_title || a.reason, minutes: a.minutes })}>▶ Focus</button>
                  {a.topic_id && <Link className="btn-primary" to={`/study?topicId=${a.topic_id}`}>Start</Link>}
                  {(!!a.picked || open) && <button type="button" className="btn-ghost" onClick={() => onRemove(a.id)}>Remove</button>}
                </div>
              )}
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
