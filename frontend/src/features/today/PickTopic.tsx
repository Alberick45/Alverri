import { useEffect, useState, type FormEvent } from "react";
import { api, post } from "../../components/api";

type Topic = { id: number; title: string; course_title: string | null };

const label = (t: Topic) => `${t.title}${t.course_title ? ` (${t.course_title})` : ""}`;

/** Choose what you want to learn today. Reshuffle keeps these. */
export function PickTopic({ onAdded }: { onAdded: () => void }) {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [text, setText] = useState("");
  const [minutes, setMinutes] = useState(20);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<Topic[]>("/api/study/topics").then(setTopics).catch((e) => setErr(e.message)); }, []);
  const chosen = topics.find((t) => label(t) === text);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!chosen) return;
    setErr(null);
    try {
      await post("/api/planner/activities/custom", { topic_id: chosen.id, minutes, type: "learn", reason: "You chose this for today." });
      setText("");
      onAdded();
    } catch (x) { setErr((x as Error).message); }
  }

  return (
    <section className="panel reveal d2">
      <h3 className="panel-title">What do you want to learn today?</h3>
      <form className="rate-row" onSubmit={add}>
        <input className="input task-input" list="today-topics" aria-label="Topic" placeholder="Start typing a topic or course" value={text} onChange={(e) => setText(e.target.value)} />
        <datalist id="today-topics">{topics.map((t) => <option key={t.id} value={label(t)} />)}</datalist>
        <input className="input" style={{ width: 90 }} type="number" min={5} max={240} aria-label="Minutes" value={minutes} onChange={(e) => setMinutes(Number(e.target.value || 0))} />
        <button type="submit" className="btn-primary" disabled={!chosen}>Add to today</button>
      </form>
      {err && <p className="banner banner-error" role="alert">{err}</p>}
    </section>
  );
}
