import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { api } from "./api";

type Topic = { id: number; title: string; course_title: string | null };
export type Command = { label: string; hint: string; run: () => void };

/** Ctrl+K: jump to any screen, action or topic from the keyboard. */
export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  const [topics, setTopics] = useState<Topic[]>([]);
  const list = useRef<HTMLUListElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    setText(""); setIndex(0);
    api<Topic[]>("/api/study/topics").then(setTopics).catch(() => setTopics([]));
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus();
  }, [open]);

  const results = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const match = (s: string) => words.every((w) => s.toLowerCase().includes(w));
    const found = commands.filter((c) => match(`${c.label} ${c.hint}`));
    if (words.length) {
      for (const t of topics) {
        if (found.length >= 30) break;
        if (match(`${t.title} ${t.course_title || ""}`)) {
          found.push({ label: t.title, hint: `Study${t.course_title ? ` · ${t.course_title}` : ""}`, run: () => navigate(`/study?topicId=${t.id}`) });
        }
      }
    }
    return found;
  }, [text, commands, topics, navigate]);

  useEffect(() => { list.current?.children[index]?.scrollIntoView({ block: "nearest" }); }, [index]);

  function pick(c: Command | undefined) {
    if (!c) return;
    onClose();
    c.run();
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(results[index]); }
    else if (e.key === "Tab") e.preventDefault();
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="palette-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div className="palette" role="dialog" aria-modal="true" aria-label="Command bar"
            initial={{ y: -16, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: -10, scale: 0.98 }}
            onMouseDown={(e) => e.stopPropagation()}>
            <div className="palette-input">
              <span aria-hidden="true">&gt;</span>
              <input autoFocus value={text} placeholder="Type a command or a topic…" aria-label="Command or topic"
                onChange={(e) => { setText(e.target.value); setIndex(0); }} onKeyDown={onKey} />
              <kbd>Esc</kbd>
            </div>
            <ul ref={list} role="listbox">
              {results.map((c, i) => (
                <li key={c.label + c.hint + i} role="option" aria-selected={i === index}
                  onMouseEnter={() => setIndex(i)} onClick={() => pick(c)}>
                  <span>{c.label}</span><small>{c.hint}</small>
                </li>
              ))}
              {!results.length && <li className="palette-none">Nothing matches.</li>}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
