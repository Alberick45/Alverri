import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, post } from "../../components/api";
import { chooseProfile } from "../../components/profile";
import { BrowserHistory } from "../imports/BrowserHistory";
import { MySchool } from "../quiz/MySchool";
import { Classes } from "../timetable/Classes";
import { Interests } from "../timetable/Interests";
import { Tasks } from "../timetable/Tasks";
import { AddFolder } from "./AddFolder";

export function SettingsPage() {
  const [courses, setCourses] = useState<{ id: number; title: string }[]>([]);
  const [version, setVersion] = useState(0);
  const load = () => api<{ id: number; title: string }[]>("/api/tree/courses").then(setCourses).catch(() => setCourses([]));
  useEffect(() => { load(); }, [version]);
  const again = () => post("/api/tree/welcome?again=true").then(() => window.location.assign("/"));
  const changed = () => setVersion((v) => v + 1);

  return (
    <div className="page">
      <header className="page-header">
        <div><h1 className="page-title">Settings</h1><p className="page-sub">Everything Alverri knows about you, in one place. All of it stays on this computer.</p></div>
      </header>
      <div className="stack">
        <MySchool onChanged={changed} />
        <Tasks courses={courses} version={version} />
        <Interests onChanged={changed} />
        <Classes />
        <AddFolder />
        <BrowserHistory />
        <section className="panel">
          <div className="panel-header"><div><h3 className="panel-title">More</h3></div></div>
          <div className="rate-row">
            <Link className="btn-secondary" to="/reminders">Reminders</Link>
            <Link className="btn-secondary" to="/backup">Backup & restore</Link>
            <button type="button" className="btn-secondary" onClick={() => chooseProfile("")}>Switch profile</button>
            <button type="button" className="btn-ghost" onClick={again}>Run the welcome again</button>
          </div>
        </section>
      </div>
    </div>
  );
}
