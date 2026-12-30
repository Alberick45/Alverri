import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../../components/api";
import { Linked } from "../../components/Linked";
import { Answer, answers, find } from "./answers";
import "./helper.css";

type Topic = { id: number; title: string };
type Turn = { asked: string; answer?: Answer; topic?: Topic; more: Answer[] };

export function Helper({ onAddTopic }: { onAddTopic: () => void }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [topics, setTopics] = useState<Topic[]>([]);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    api<Topic[]>("/api/study/topics").then(setTopics).catch(() => setTopics([]));
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [turns, open]);

  function ask(asked: string, known?: Answer) {
    if (!asked.trim()) return;
    // the longest of your topic names found in the question
    const topic = known ? undefined : topics
      .filter((t) => t.title.length > 2 && asked.toLowerCase().includes(t.title.toLowerCase()))
      .sort((a, b) => b.title.length - a.title.length)[0];
    const [first, ...rest] = known ? [known] : find(asked);
    setTurns((t) => [...t, { asked, answer: topic ? undefined : first, topic, more: known || topic ? [] : rest.slice(0, 2) }]);
    setText("");
  }

  const go = (path: string) => { setOpen(false); navigate(path); };
  const suggestions = [...answers.filter((a) => a.page === pathname), ...answers.filter((a) => a.page !== pathname)].slice(0, 4);

  return (
    <>
      {open && (
        <section className="helper-panel" role="dialog" aria-label="Helper">
          <header className="helper-head">
            <img src="/helper.png" alt="" />
            <strong>Need a hand?</strong>
            <Linked text="[Full guide](/help)" onFollow={() => setOpen(false)} />
            {turns.length > 0 && <button type="button" className="btn-ghost" onClick={() => setTurns([])}>Clear</button>}
            <button type="button" className="btn-ghost" aria-label="Close helper" onClick={() => setOpen(false)}>✕</button>
          </header>

          <div className="helper-body" aria-live="polite">
            <p className="helper-answer">Ask me how to do something in Alverri, or type a topic name to study it.</p>
            {turns.map((turn, i) => (
              <div key={i} className="helper-turn">
                <p className="helper-asked">{turn.asked}</p>
                <div className="helper-answer">
                  {turn.topic && (
                    <>
                      <p>I can't teach the subject myself, but your topic <b>{turn.topic.title}</b> has recall, practice and your own sources.</p>
                      <button type="button" className="btn-primary" onClick={() => go(`/study?topicId=${turn.topic!.id}`)}>Study {turn.topic.title}</button>
                    </>
                  )}
                  {turn.answer && turn.answer.lines.map((line) => <p key={line}><Linked text={line} onFollow={() => setOpen(false)} /></p>)}
                  {turn.answer?.id === "add-topic" && <button type="button" className="btn-primary" onClick={() => { setOpen(false); onAddTopic(); }}>Add a topic now</button>}
                  {!turn.answer && !turn.topic && <p>I don't know that one yet. Try other words, pick a question below, or look at <Linked text="[Help](/help)" onFollow={() => setOpen(false)} />.</p>}
                </div>
                {turn.more.length > 0 && (
                  <div className="helper-chips">
                    <span>Or did you mean:</span>
                    {turn.more.map((a) => <button key={a.id} type="button" className="course-chip" onClick={() => ask(a.question, a)}>{a.question}</button>)}
                  </div>
                )}
              </div>
            ))}
            <div className="helper-chips">
              {suggestions.map((a) => <button key={a.id} type="button" className="course-chip" onClick={() => ask(a.question, a)}>{a.question}</button>)}
            </div>
            <div ref={end} />
          </div>

          <form className="helper-ask" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <input ref={input} className="input" aria-label="Your question" placeholder="Type your question..." value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="btn-primary" disabled={!text.trim()}>Ask</button>
          </form>
        </section>
      )}
      <button type="button" className="helper-button" aria-expanded={open} aria-label={open ? "Close helper" : "Ask for help"} title="Ask for help" onClick={() => setOpen((v) => !v)}>
        <img src="/helper.png" alt="" />
      </button>
    </>
  );
}
