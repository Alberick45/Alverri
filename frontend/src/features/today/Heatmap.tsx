import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { api } from "../../components/api";
import { dayKey } from "../../components/prefs";

type Day = { date: string; done: number; minutes: number };
const WEEKS = 17;

/** Which days you finished something. It counts what you did and never nags about the days you did not. */
export function Heatmap({ version }: { version: unknown }) {
  const [days, setDays] = useState<Day[] | null>(null);
  useEffect(() => { api<Day[]>(`/api/planner/history?days=${WEEKS * 7}`).then(setDays).catch(() => setDays(null)); }, [version]);

  const byDate = new Map((days || []).map((d) => [d.date, d]));
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) - (WEEKS - 1) * 7);
  const cells = Array.from({ length: WEEKS * 7 }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    return { key: dayKey(d), date: d, future: d > today };
  });

  let run = 0;
  for (let i = 0; i < WEEKS * 7; i++) {
    const key = dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i));
    if (byDate.has(key)) run++;
    else if (i > 0) break; // today is still open
  }
  const minutes = (days || []).reduce((s, d) => s + d.minutes, 0);
  const level = (m: number) => (m === 0 ? 0 : m < 20 ? 1 : m < 40 ? 2 : m < 70 ? 3 : 4);

  return (
    <section className="panel bento-wide">
      <div className="panel-header">
        <div>
          <h3 className="panel-title">Your study calendar</h3>
          <p className="panel-sub">One square is one day, one column is one week. The colour shows how many minutes you finished that day; the outlined square is today.</p>
          <p className="panel-sub">
            {days === null ? "Restart Alverri to see your history."
              : byDate.size === 0 ? "Finish one activity and the first square lights up."
                : `${byDate.size} day${byDate.size > 1 ? "s" : ""} studied · ${minutes} minutes${run > 1 ? ` · ${run} days in a row` : ""}`}
          </p>
        </div>
        <div className="heat-key">{["none", "1-19 min", "20-39", "40-69", "70 or more"].map((label, l) => <span key={label}><i className={`heat l${l}`} />{label}</span>)}</div>
      </div>
      <div className="heat-grid" role="img" aria-label={`${byDate.size} days studied in the last ${WEEKS} weeks`}>
        {cells.map((c, i) => {
          const d = byDate.get(c.key);
          return (
            <motion.i key={c.key} className={`heat l${level(d?.minutes || 0)}${c.future ? " future" : ""}${c.key === dayKey(today) ? " today" : ""}`}
              title={c.future ? "" : `${c.date.toDateString()}: ${d ? `${d.done} done, ${d.minutes} min` : "nothing finished"}`}
              initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.floor(i / 7) * 0.025 + (i % 7) * 0.012 }} />
          );
        })}
      </div>
    </section>
  );
}
