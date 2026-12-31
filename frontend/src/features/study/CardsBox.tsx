import { useState } from "react";
import { AskAI } from "./AskAI";
import { post } from "../../components/api";
import { RATINGS, type Card, type Material } from "./types";

/** Question cards, self-marked. One score per round is recorded for the topic. */
export function CardsBox({ material, onRate }: { material: Material; onRate: (score: number) => Promise<void> }) {
  const [cards, setCards] = useState<Card[]>(material.questions);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);
  const [scores, setScores] = useState<number[]>([]);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const card = cards[index];
  const finished = cards.length > 0 && index >= cards.length;

  async function rate(score: number) {
    const next = [...scores, score];
    setScores(next); setShown(false); setIndex(index + 1); setErr(null);
    if (index + 1 === cards.length) {
      try { await onRate(next.reduce((a, b) => a + b, 0) / next.length); } catch (e) { setErr((e as Error).message); }
    }
  }
  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    try {
      const c = await post<Card>("/api/study/cards", { topic_id: material.topic.id, question, answer });
      setCards([...cards, c]); setQuestion(""); setAnswer("");
    } catch (x) { setErr((x as Error).message); }
  }

  return (
    <>
    <section className="panel">
      <div className="panel-header">
        <div>
          <h3 className="panel-title">2. Question cards</h3>
          <p className="panel-sub">{cards.length ? `${cards.length} card${cards.length === 1 ? "" : "s"}. Answer in your head or aloud before you look.` : "No cards yet. Add one below, or import a conversation that has questions."}</p>
        </div>
        {card && <span className="pill">{index + 1} / {cards.length}</span>}
      </div>
      {card && (
        <div className="flashcard">
          <p className="flashcard-q">{card.question}</p>
          {card.source_label !== "mine" && <span className="tag recall">{card.source_label}</span>}
          {!shown ? <button type="button" className="btn-primary" onClick={() => setShown(true)}>Show answer</button> : (
            <>
              <p className="flashcard-a">{card.answer || "No answer was saved for this one. Check your notes."}</p>
              <div className="rate-row">{RATINGS.map((r) => <button key={r.score} type="button" className="btn-secondary" onClick={() => rate(r.score)}>{r.label}</button>)}</div>
            </>
          )}
        </div>
      )}
      {finished && (
        <div className="banner banner-ok">
          Round done: {Math.round(scores.reduce((a, b) => a + b, 0) / (scores.length || 1))}%.{" "}
          <button type="button" className="btn-ghost" onClick={() => { setIndex(0); setScores([]); }}>Go again</button>
        </div>
      )}
      {err && <p className="banner banner-error" role="alert">{err}</p>}
      <details className="add-card">
        <summary>Add a card</summary>
        <form className="form" onSubmit={add}>
          <label className="field"><span>Question</span><input className="input" value={question} onChange={(e) => setQuestion(e.target.value)} required /></label>
          <label className="field"><span>Answer</span><textarea className="input" value={answer} onChange={(e) => setAnswer(e.target.value)} required /></label>
          <button type="submit" className="btn-secondary">Save card</button>
        </form>
      </details>
    </section>
      <AskAI topicId={material.topic.id} onAdded={(more) => setCards((all) => [...all, ...more])} />
    </>
  );
}
