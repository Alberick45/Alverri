import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { api, post } from "../../components/api";
import { Ring } from "../../components/Ring";
import { burst } from "../../components/confetti";
import { CardsBox } from "./CardsBox";
import { ModelBox } from "./ModelBox";
import { NotesBox } from "../notes/NotesBox";
import { Interact } from "../interact/Interact";
import { WebLessons } from "../web/WebLessons";
import { Practice } from "./Practice";
import { StudyElsewhere } from "../today/StudyElsewhere";
import { SourceList } from "./SourceList";
import { RecallBox } from "./RecallBox";
import { TopicPicker, type Topic } from "./TopicPicker";
import { Files } from "../../components/Files";
import type { Material } from "./types";

const TABS = ["Recall", "Cards", "Practice", "Lessons", "Saved answers", "Learn with other tools"] as const;
type Tab = (typeof TABS)[number];

export function StudyPage() {
  const [params, setParams] = useSearchParams();
  const topicId = Number(params.get("topicId")) || 0;
  const [topics, setTopics] = useState<Topic[]>([]);
  const [material, setMaterial] = useState<Material | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [mastery, setMastery] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("Recall");
  const asked = TABS.find((t) => t === params.get("tab")) ?? "Recall";
  useEffect(() => { setTab(asked); }, [topicId, asked]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { api<Topic[]>("/api/study/topics").then(setTopics).catch((e) => setErr(e.message)); }, []);
  useEffect(() => {
    let current = true;
    setMaterial(null); setResult(null); setErr(null); setMastery(null);
    if (topicId) api<Material>(`/api/study/material/${topicId}`)
      .then((m) => { if (current) { setMaterial(m); setMastery(m.progress?.mastery ?? null); } })
      .catch((e) => { if (current) setErr(e.message); });
    return () => { current = false; };
  }, [topicId]);

  async function record(score: number) {
    const r = await post<{ mastery: number; next_review_date: string }>("/api/study/attempts", { topic_id: topicId, score: Math.round(score), seconds: 0 });
    setMastery(r.mastery);
    setResult(`Next review ${r.next_review_date}.`);
    if (score >= 100) burst(window.innerWidth / 2, 220);
  }

  const next = material?.progress?.next_review_date;
  return (
    <div className="page">
      <header className="study-hero">
        <div className="study-hero-text">
          <div className="hero-path">study{material?.topic.course_title ? ` / ${material.topic.course_title}` : ""}</div>
          <h1 className="page-title">{material ? material.topic.title : "Study room"}</h1>
          <p className="page-sub">{material ? result || (next ? `Next review ${next}.` : "Not studied yet.") : "Recall, check against your own sources, and Alverri schedules the next review."}</p>
          <select className="input" aria-label="Topic" value={topicId || ""} onChange={(e) => setParams(e.target.value ? { topicId: e.target.value } : {})}>
            <option value="">Choose a topic...</option>
            {topics.map((t) => <option key={t.id} value={t.id}>{t.title}{t.course_title ? ` (${t.course_title})` : ""}</option>)}
          </select>
        </div>
        {material && (
          <Ring value={(mastery ?? 0) / 100} size={112} stroke={10}>
            <strong className="ring-big">{mastery === null ? "–" : `${Math.round(mastery)}%`}</strong>
            <span className="ring-small">mastery</span>
          </Ring>
        )}
      </header>
      {err && <div className="banner banner-error" role="alert">{err}</div>}
      {material && (["parents", "children"] as const).map((key) => material.family[key].length > 0 && (
        <nav key={key} className="family" aria-label={key === "parents" ? "Part of" : "Subtopics"}>
          <span>{key === "parents" ? "Part of" : "Subtopics"}</span>
          {material.family[key].map((t) => <Link key={t.id} className="course-chip" to={`/study?topicId=${t.id}`}>{t.title}</Link>)}
        </nav>
      ))}
      {!material ? (topicId ? <p className="empty-note">Loading...</p> : <TopicPicker topics={topics} />) : (
        <div key={material.topic.id}>
          <div className="tabs" role="tablist" aria-label="Ways to study">
            {TABS.map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className="tab" onClick={() => setTab(t)}>
                {tab === t && <motion.span layoutId="tab-pill" className="tab-pill" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span>{t}</span>
              </button>
            ))}
          </div>
          <Files topicId={material.topic.id} />
          {/* every tab stays mounted, so what you typed is still there when you come back */}
          <div className="tab-panel today-layout" hidden={tab !== "Recall"}>
            <div className="stack"><RecallBox material={material} onRate={record} /></div>
            <div className="stack"><SourceList passages={material.passages} /></div>
          </div>
          <div className="tab-panel stack" hidden={tab !== "Cards"}><CardsBox material={material} onRate={record} /></div>
          <div className="tab-panel stack" hidden={tab !== "Practice"}>
            <Practice topicId={material.topic.id} />
            <Interact topicId={material.topic.id} title={material.topic.title} />
          </div>
          <div className="tab-panel stack" hidden={tab !== "Lessons"}><WebLessons search={`${material.topic.title} ${material.topic.course_title || ""}`} topicId={material.topic.id} /></div>
          <div className="tab-panel stack" hidden={tab !== "Saved answers"}><NotesBox topicId={material.topic.id} /></div>
          <div className="tab-panel stack" hidden={tab !== "Learn with other tools"}>
            <StudyElsewhere topicId={material.topic.id} />
            <ModelBox topicId={material.topic.id} ready={material.model_ready} onRate={record} />
          </div>
        </div>
      )}
    </div>
  );
}
