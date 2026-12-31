import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, post } from "../../components/api";

type Course = { course_id: number; message: string; next_id: number | null; test: boolean; can_quiet: boolean };
type Advice = { courses: Course[]; unopened: number; ask_class?: boolean };
type Goal = { id: number; title: string; days_left: number; percent: number; idle: number | null; neglected: boolean };
type Interests = { active: string | null; waiting: { id: number; name: string }[]; suggestion: { name: string; why: string } | null };

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

/** What to do about what is slipping, and what you are aiming for. */
export function Needs({ version }: { version: unknown }) {
  const [advice, setAdvice] = useState<Advice>({ courses: [], unopened: 0 });
  const [goals, setGoals] = useState<Goal[]>([]);
  const [extra, setExtra] = useState<Interests | null>(null);
  useEffect(() => {
    api<Advice>("/api/life/advice").then(setAdvice).catch(() => undefined);
    api<{ goals: Goal[] }>("/api/planner/tasks/needs").then((r) => setGoals(r.goals)).catch(() => undefined);
    api<Interests>("/api/life/interests").then(setExtra).catch(() => undefined);
  }, [version]);
  const suggestion = extra?.suggestion;
  const interests = [...(extra?.active ? [`${extra.active} (now)`] : []), ...(extra?.waiting || []).map((w) => w.name).filter((n) => n !== extra?.active)];
  const fine = (id: number) => post<Advice>(`/api/life/advice/${id}/fine`).then(setAdvice).catch(() => undefined);

  return (
    <section className="panel">
      <div className="panel-header"><div><h3 className="panel-title">Your goals and what needs your time</h3></div></div>
      <ul className="note-list">
        {!goals.length && <li>You have no goal yet. <Link to="/settings">Set one</Link></li>}
        <li>{interests.length ? <>Interests: {interests.join(", ")}. </> : <>No interests listed yet. </>}<Link to="/settings">Change</Link></li>
        {advice.ask_class && <li>Which class are you in, and what do you take? <Link to="/quiz">Tell Alverri</Link></li>}
        {advice.courses.map((c) => (
          <li key={c.course_id}>
            {c.message}{" "}
            {c.test && <Link to={`/quiz?course=${c.course_id}`}>Test me</Link>}{" "}
            {c.next_id && <Link to={`/study?topicId=${c.next_id}`}>Start</Link>}{" "}
            {c.can_quiet && <button type="button" className="btn-ghost" onClick={() => fine(c.course_id)}>I'm fine</button>}
          </li>
        ))}
        {goals.map((g) => (
          <li key={g.id}>
            <strong>{g.title}</strong>: {g.percent}%, {g.days_left < 0 ? `${days(-g.days_left)} past its date` : `${days(g.days_left)} left`}.
            {g.neglected && <em> {g.idle === null ? "Not started yet." : `Nothing for ${days(g.idle)}.`} Still want it? <Link to="/timetable">Change it</Link></em>}
          </li>
        ))}
        {suggestion && <li>Ready for something new? I suggest <strong>{suggestion.name}</strong> because {suggestion.why}. <Link to="/timetable">Choose</Link></li>}
        {advice.unopened > 0 && <li>{days(advice.unopened)} with free time when Alverri was not opened.</li>}
      </ul>
    </section>
  );
}
