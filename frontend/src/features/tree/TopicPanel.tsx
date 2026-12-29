import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../components/api";
import type { Material } from "../study/types";
import { STAGES, type Course, type Resource, type Topic } from "./types";

function Files({ files, onTopics }: { files: Resource[]; onTopics: (file: Resource) => void }) {
  const nav = useNavigate();
  return (
    <div className="map-panel-section">
      <div className="map-panel-label">Files</div>
      {files.map((r) => (
        <div key={r.id} className="map-panel-file-box">
          <span className="map-panel-file">{r.title}</span>
          <div>
            <a className="btn-ghost" href={`/api/library/resources/${r.id}/open`} target="_blank" rel="noreferrer">Open</a>
            {/\.pdf$/i.test(r.title) && <button type="button" className="btn-secondary" onClick={() => onTopics(r)}>Find topics in it</button>}
          </div>
        </div>
      ))}
      <button type="button" className="btn-ghost" onClick={() => nav("/library")}>{files.length ? "Link more in Library" : "Link a file in Library"}</button>
    </div>
  );
}

export function TopicPanel({ topic, onStatus, onLink, onTopics }: { topic: Topic; onStatus: (status: string) => void; onLink: () => void; onTopics: (file: Resource) => void }) {
  const nav = useNavigate();
  const [material, setMaterial] = useState<Material | null>(null);
  const [files, setFiles] = useState<Resource[]>([]);

  useEffect(() => {
    let current = true;
    setMaterial(null); setFiles([]);
    api<Material>(`/api/study/material/${topic.id}`).then((m) => { if (current) setMaterial(m); }).catch(() => {});
    Promise.all([
      api<Resource[]>(`/api/library/topics/${topic.id}/resources`),
      topic.course_id ? api<Resource[]>(`/api/library/courses/${topic.course_id}/resources`) : Promise.resolve([]),
    ]).then(([a, b]) => { if (current) setFiles([...new Map([...a, ...b].map((r) => [r.id, r])).values()]); }).catch(() => {});
    return () => { current = false; };
  }, [topic.id, topic.course_id]);

  return (
    <>
      <div className="map-panel-kicker">{topic.course_title || topic.kind}</div>
      <h2 className="map-panel-title">{topic.title}</h2>
      <div className="map-panel-status">{STAGES[topic.stage].label}{topic.mastery === null ? "" : ` · mastery ${Math.round(topic.mastery)}%`}</div>
      <button type="button" className="btn-primary" onClick={() => nav(`/study?topicId=${topic.id}`)}>Study this</button>
      {topic.kind === "research" && <button type="button" className="btn-secondary" onClick={() => nav(`/research?topicId=${topic.id}`)}>Open research board</button>}
      {material && (
        <div className="map-panel-section">
          <div className="map-panel-label">Saved notes: {material.notes.length} · Cards: {material.questions.length} · Links: {material.links.length}</div>
          {material.notes.slice(0, 3).map((n) => <p key={n.id} className="map-panel-note">{n.text}</p>)}
          {!material.notes.length && <button type="button" className="btn-ghost" onClick={() => nav("/import")}>Import notes from an AI chat</button>}
        </div>
      )}
      <Files files={files} onTopics={onTopics} />
      <button type="button" className="btn-ghost" onClick={onLink}>Link to another topic</button>
      <div className="map-panel-actions">
        <button type="button" className="btn-secondary" onClick={() => onStatus(topic.status === "done" ? "active" : "done")}>{topic.status === "done" ? "Not done" : "Done"}</button>
        <button type="button" className="btn-secondary" onClick={() => onStatus("archived")}>Archive</button>
        <button type="button" className="btn-danger" onClick={() => { if (window.confirm(`Delete "${topic.title}"? You can restore it from the hidden list.`)) onStatus("deleted"); }}>Delete</button>
      </div>
    </>
  );
}

export function CoursePanel({ course, onStatus, onTopics }: { course: Course; onStatus: (status: string) => void; onTopics: (file: Resource) => void }) {
  const [files, setFiles] = useState<Resource[]>([]);
  useEffect(() => {
    let current = true;
    setFiles([]);
    api<Resource[]>(`/api/library/courses/${course.id}/resources`).then((r) => { if (current) setFiles(r); }).catch(() => {});
    return () => { current = false; };
  }, [course.id]);
  return (
    <>
      <div className="map-panel-kicker">Course</div>
      <h2 className="map-panel-title">{course.title}</h2>
      <div className="map-panel-status">{course.credits} credits · {course.status || "active"}</div>
      <Files files={files} onTopics={onTopics} />
      <div className="map-panel-actions">
        <button type="button" className="btn-secondary" onClick={() => onStatus(course.status === "done" ? "active" : "done")}>{course.status === "done" ? "Not done" : "Done"}</button>
        <button type="button" className="btn-secondary" onClick={() => onStatus("archived")}>Archive</button>
        <button type="button" className="btn-danger" onClick={() => { if (window.confirm("Delete this course from Alverri? Only Alverri's record is removed. Your files on disk are not deleted.")) onStatus("deleted"); }}>Delete</button>
      </div>
    </>
  );
}
