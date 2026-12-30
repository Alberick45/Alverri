import { useEffect, useState } from "react";
import { api, post } from "../../components/api";

type Reminder = { id: number; time: string; days: string[]; enabled: boolean };
type Draft = Omit<Reminder, "id">;

const DAYS: [string, string][] = [["mon", "Mon"], ["tue", "Tue"], ["wed", "Wed"], ["thu", "Thu"], ["fri", "Fri"], ["sat", "Sat"], ["sun", "Sun"]];
const EVERY = DAYS.map(([key]) => key);
const QUICK: [string, string][] = [["Morning", "07:00"], ["Afternoon", "13:00"], ["Evening", "19:00"]];

function DayPicker({ days, onChange, disabled }: { days: string[]; onChange: (days: string[]) => void; disabled: boolean }) {
  return (
    <div className="rate-row">
      {DAYS.map(([key, label]) => (
        <label key={key}>
          <input type="checkbox" disabled={disabled} checked={days.includes(key)} onChange={(e) => onChange(e.target.checked ? [...days, key] : days.filter((d) => d !== key))} /> {label}
        </label>
      ))}
    </div>
  );
}

export function RemindersPage() {
  const [items, setItems] = useState<Reminder[]>([]);
  const [supported, setSupported] = useState(true);
  const [draft, setDraft] = useState<Draft>({ time: "07:00", days: EVERY, enabled: true });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    const r = await api<{ supported: boolean; items: Reminder[] }>("/api/reminders");
    setSupported(r.supported);
    setItems(r.items);
  };
  useEffect(() => { load().catch((e) => setErr((e as Error).message)); }, []);

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true); setErr(null); setNote(null);
    try { await work(); await load(); setNote(done); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  const put = (r: Reminder) => api(`/api/reminders/${r.id}`, { method: "PUT", body: JSON.stringify(r) });
  const off = busy || !supported;

  return (
    <div className="reveal">
      <h1 className="page-title">Reminders</h1>
      {!supported && <p className="banner">Reminders and the desktop icon work on Windows only.</p>}
      {err && <p className="banner banner-error" role="alert">{err}</p>}
      {note && <p className="banner" role="status">{note}</p>}

      <section className="panel" style={{ display: "grid", gap: 14, justifyItems: "start", marginTop: 18 }}>
        <h3 className="panel-title">Desktop icon</h3>
        <p className="panel-sub">Puts an Alverri icon on your desktop. Double-click it to start. Run this again if you move the Alverri folder.</p>
        <button type="button" className="btn-primary" disabled={off} onClick={() => run(() => post("/api/reminders/shortcut"), "The Alverri icon is on your desktop.")}>Add to desktop</button>
      </section>

      <section className="panel" style={{ display: "grid", gap: 14, justifyItems: "start", marginTop: 18 }}>
        <h3 className="panel-title">When do you want to learn?</h3>
        <p className="panel-sub">Windows shows a notification at each time, even when Alverri is closed. Press "Start learning" on it to open the app. If the computer was off, it appears when you are next on.</p>
        {items.map((r) => (
          <div key={r.id} className="rate-row">
            <input type="time" className="input" style={{ width: "auto" }} aria-label="Reminder time" disabled={off} value={r.time}
              onChange={(e) => setItems(items.map((i) => (i.id === r.id ? { ...i, time: e.target.value } : i)))} />
            <DayPicker days={r.days} disabled={off} onChange={(days) => setItems(items.map((i) => (i.id === r.id ? { ...i, days } : i)))} />
            <button type="button" className="btn-ghost" disabled={off} onClick={() => run(() => put(r), "Saved.")}>Save</button>
            <button type="button" className="btn-ghost" disabled={off} onClick={() => run(() => put({ ...r, enabled: !r.enabled }), r.enabled ? "Paused." : "Switched on.")}>{r.enabled ? "Pause" : "Switch on"}</button>
            <button type="button" className="btn-danger" disabled={off} onClick={() => run(() => api(`/api/reminders/${r.id}`, { method: "DELETE" }), "Removed.")}>Remove</button>
            {!r.enabled && <span className="empty-note">paused</span>}
          </div>
        ))}
        {items.length === 0 && <p className="empty-note">No reminders yet.</p>}

        <h4>Add a time</h4>
        <div className="rate-row">
          {QUICK.map(([label, time]) => (
            <button key={label} type="button" className="btn-ghost" disabled={off} onClick={() => setDraft({ ...draft, time })}>{label}</button>
          ))}
          <input type="time" className="input" style={{ width: "auto" }} aria-label="New reminder time" disabled={off} value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} />
        </div>
        <DayPicker days={draft.days} disabled={off} onChange={(days) => setDraft({ ...draft, days })} />
        <div className="rate-row">
          <button type="button" className="btn-primary" disabled={off} onClick={() => run(() => post("/api/reminders", draft), `Reminder set for ${draft.time}.`)}>Add reminder</button>
          <button type="button" className="btn-ghost" disabled={off} onClick={() => run(() => post("/api/reminders/test"), "Sent. Look at the bottom right of your screen. Nothing there? Check that Windows notifications are on and Do not disturb is off.")}>Show me a test notification</button>
        </div>
      </section>
      {busy && <p className="empty-note">Talking to Windows...</p>}
    </div>
  );
}
