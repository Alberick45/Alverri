import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, post } from "../../components/api";
import { CardsBox } from "./CardsBox";
import { ModelBox } from "./ModelBox";
import { NotesBox } from "../notes/NotesBox";
import { Interact } from "../interact/Interact";
import { WebLessons } from "../web/WebLessons";
import { Practice } from "./Practice";
import { StudyElsewhere } from "../today/StudyElsewhere";
import { SourceList } from "./SourceList";
import { RecallBox } from "./RecallBox";
import type { Material } from "./types";

type Topic = { id: number; title: string; course_title: string | null };

export function StudyPage() {
  const [params, setParams] = useSearchParams();
  const topicId = Number(params.get("topicId")) || 0;
  const [topics, setTopics] = useState<Topic[]>([]);
  const [material, setMaterial] = useState<Material | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { api<Topic[]>("/api/study/topics").then(setTopics).catch((e) => setErr(e.message)); }, []);
  useEffect(() => {
    let current = true;
    setMaterial(null); setResult(null); setErr(null);
    if (topicId) api<Material>(`/api/study/material/${topicId}`).then((m) => { if (current) setMaterial(m); }).catch((e) => { if (current) setErr(e.message); });
    return () => { current = false; };
  }, [topicId]);

  async function record(score: number) {
    const r = await post<{ mastery: number; next_review_date: string }>("/api/study/attempts", { topic_id: topicId, score: Math.round(score), seconds: 0 });
    setResult(`Mastery ${Math.round(r.mastery)}%. Next review ${r.next_review_date}.`);
  }

  const progress = material?.progress;
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">Study room</h1>
          <p className="page-sub">Recall, check against your own sources, and Alverri schedules the next review.</p>
        </div>
      </header>
      {err && <div className="banner banner-error" role="alert">{err}</div>}
      <div className="study-bar">
        <select className="input" aria-label="Topic" value={topicId || ""} onChange={(e) => setParams(e.target.value ? { topicId: e.target.value } : {})}>
          <option value="">Choose a topic...</option>
          {topics.map((t) => <option key={t.id} value={t.id}>{t.title}{t.course_title ? ` (${t.course_title})` : ""}</option>)}
        </select>
        <span role="status">{result || (progress ? `Mastery ${Math.round(progress.mastery)}%. Next review ${progress.next_review_date}.` : material ? "Not studied yet." : "")}</span>
      </div>
      {material && (["parents", "children"] as const).map((key) => material.family[key].length > 0 && (
        <nav key={key} className="family" aria-label={key === "parents" ? "Part of" : "Subtopics"}>
          <span>{key === "parents" ? "Part of" : "Subtopics"}</span>
          {material.family[key].map((t) => <Link key={t.id} className="course-chip" to={`/study?topicId=${t.id}`}>{t.title}</Link>)}
        </nav>
      ))}
      {!material ? <p className="empty-note">{topicId ? "Loading..." : "Pick a topic to start."}</p> : (
        <div key={material.topic.id}>
        <div className="today-layout">
          <div className="stack">
            <RecallBox material={material} onRate={record} />
            <CardsBox material={material} onRate={record} />
            <Practice topicId={material.topic.id} />
            <StudyElsewhere topicId={material.topic.id} />
          </div>
          <div className="stack">
            <SourceList passages={material.passages} />
            <ModelBox topicId={material.topic.id} ready={material.model_ready} onRate={record} />
          </div>
        </div>
        {/* full width: tables and graphs need the room */}
        <div className="stack wide-tools">
          <WebLessons topicId={material.topic.id} />
          <NotesBox topicId={material.topic.id} />
          <Interact topicId={material.topic.id} title={material.topic.title} />
        </div>
        </div>
      )}
    </div>
  );
}
