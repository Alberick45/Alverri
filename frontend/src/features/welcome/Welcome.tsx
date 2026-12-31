import { useEffect, useState, type ReactNode } from "react";
import { api, post } from "../../components/api";
import { profileId } from "../../components/profile";
import { BrowserHistory } from "../imports/BrowserHistory";
import { MySchool } from "../quiz/MySchool";
import { AddFolder } from "../settings/AddFolder";
import { Classes } from "../timetable/Classes";
import { Interests } from "../timetable/Interests";
import { Tasks } from "../timetable/Tasks";

/** The first time a profile opens: a few questions, so you are not asked for them later. Every step can be skipped. */
export function Welcome({ children }: { children: ReactNode }) {
  const [done, setDone] = useState<boolean | null>(null);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [typed, setTyped] = useState("");
  useEffect(() => {
    api<{ done: boolean }>("/api/tree/welcome").then((r) => setDone(r.done)).catch(() => setDone(true));
    api<{ id: string; name: string }[]>("/api/profiles").then((all) => setName(all.find((p) => p.id === profileId())?.name || "")).catch(() => undefined);
  }, []);
  if (done === null) return null;
  if (done) return <>{children}</>;

  const finish = () => post("/api/tree/welcome").then(() => setDone(true)).catch(() => setDone(true));
  const unnamed = !name || name === "Me";
  const hello = unnamed ? "there" : name;
  async function rename() {
    const all = await api<{ id: string; name: string; avatar: string }[]>("/api/profiles");
    const mine = all.find((p) => p.id === profileId());
    if (mine && typed.trim()) { await api(`/api/profiles/${mine.id}`, { method: "PUT", body: JSON.stringify({ ...mine, name: typed }) }); setName(typed.trim()); }
  }
  const next = () => (step === 0 && typed.trim() ? rename().catch(() => undefined) : Promise.resolve()).then(() => (last ? finish() : setStep(step + 1)));
  const steps: { title: string; why: string; body: ReactNode }[] = [
    { title: `Hello ${hello}`, why: "A few questions, about three minutes. Skip anything; you can change it all later in Settings.", body: (
      <section className="panel">
        {unnamed && <label className="field"><span>What should I call you?</span><input className="input" maxLength={40} autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} /></label>}
        <h3 className="panel-title">Alverri works offline</h3>
        <ul className="note-list">
          <li>What you add is stored on this computer, in your own profile. Nothing is uploaded.</li>
          <li>It uses the internet only for things you switch on or press: background lessons (topic and course names go to the sites listed), reading link pages, and video search.</li>
          <li>Prompts you copy go to an AI only if you paste them there.</li>
          <li>Profiles have no password, so others using this computer can open them.</li>
        </ul>
      </section>) },
    { title: "Your school", why: "So Alverri knows your class and what you take.", body: <MySchool onChanged={() => undefined} /> },
    { title: "Your goals", why: "What do you want to manage by the end of this month or term? Choose Goal in the list.", body: <Tasks courses={[]} version={0} /> },
    { title: "Your interests", why: "Anything you want to learn beyond school. You work on one at a time.", body: <Interests onChanged={() => undefined} /> },
    { title: "Your timetable", why: "If you are on a break, skip this and add it when school starts.", body: <Classes /> },
    { title: "Your files and links", why: "Optional. Add your notes folder, or sort links you already visited.", body: <><AddFolder /><BrowserHistory /></> },
  ];
  const now = steps[step];
  const last = step === steps.length - 1;

  return (
    <main className="welcome">
      <header>
        <p className="panel-sub">Step {step + 1} of {steps.length}</p>
        <h1 className="page-title">{now.title}</h1>
        <p className="page-sub">{now.why}</p>
      </header>
      <div className="stack" key={step}>{now.body}</div>
      <footer className="rate-row">
        {step > 0 && <button type="button" className="btn-ghost" onClick={() => setStep(step - 1)}>Back</button>}
        <button type="button" className="btn-primary" onClick={next}>{last ? "Show my day" : "Next"}</button>
        <button type="button" className="btn-ghost" onClick={finish}>Skip the rest</button>
      </footer>
    </main>
  );
}
