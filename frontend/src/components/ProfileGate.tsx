import { useEffect, useState, type ReactNode } from "react";
import { api, post } from "./api";
import { chooseProfile, profileId, setProfileCookie } from "./profile";

type Person = { id: string; name: string; avatar: string };
const SYMBOLS = ["🐝", "🦊", "🐼", "🦁", "🐢", "🦉", "🚀", "⚽", "🎨", "📚"];

export function Face({ avatar }: { avatar: string }) {
  return avatar.startsWith("data:") ? <img src={avatar} alt="" /> : <span aria-hidden="true">{avatar}</span>;
}

/** A photo is shrunk here, so only a small square is ever saved. */
function shrink(file: File): Promise<string> {
  return createImageBitmap(file).then((image) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const side = Math.min(image.width, image.height);
    canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 128, 128);
    return canvas.toDataURL("image/jpeg", 0.8);
  });
}

export function ProfileGate({ children }: { children: ReactNode }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [edit, setEdit] = useState<Person | null>(null);
  const [managing, setManaging] = useState(false);
  const [error, setError] = useState("");
  const chosen = profileId();
  const fail = (e: unknown) => setError((e as Error).message);
  const load = () => api<Person[]>("/api/profiles").then(setPeople).catch(fail);
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!chosen) return;
    const mine = () => setProfileCookie(chosen);  // plain links and downloads follow the window in front
    mine();
    window.addEventListener("focus", mine);
    return () => window.removeEventListener("focus", mine);
  }, [chosen]);

  if (people && chosen && people.some((p) => p.id === chosen)) return <>{children}</>;
  if (!people) return <div className="profile-screen">{error && <p role="alert">{error}</p>}</div>;

  async function save() {
    if (!edit) return;
    try {
      if (edit.id) await api(`/api/profiles/${edit.id}`, { method: "PUT", body: JSON.stringify(edit) });
      else await post("/api/profiles", edit);
      setEdit(null); setError(""); await load();
    } catch (e) { fail(e); }
  }
  async function remove(person: Person) {
    if (!window.confirm(`Remove ${person.name}'s profile? Their data is moved aside on this computer.`)) return;
    try { await api(`/api/profiles/${person.id}`, { method: "DELETE" }); setEdit(null); await load(); }
    catch (e) { fail(e); }
  }

  return (
    <main className="profile-screen">
      <h1>{edit ? (edit.id ? "Change profile" : "New profile") : "Who's studying?"}</h1>
      {error && <p className="banner banner-error" role="alert">{error}</p>}
      {!edit ? <>
        <ul className="profile-grid">
          {people.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => (managing ? setEdit(p) : chooseProfile(p.id))}>
                <span className="profile-face"><Face avatar={p.avatar} /></span>{p.name}{managing && <small>Change</small>}
              </button>
            </li>
          ))}
          <li><button type="button" onClick={() => setEdit({ id: "", name: "", avatar: SYMBOLS[people.length % SYMBOLS.length] })}><span className="profile-face">+</span>Add profile</button></li>
        </ul>
        <button type="button" className="btn-ghost" onClick={() => setManaging(!managing)}>{managing ? "Done" : "Manage profiles"}</button>
      </> : (
        <div className="profile-form">
          <span className="profile-face"><Face avatar={edit.avatar} /></span>
          <input className="input" aria-label="Name" placeholder="Name" maxLength={40} autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && save()} />
          <div className="profile-symbols">{SYMBOLS.map((s) => <button key={s} type="button" aria-pressed={edit.avatar === s} onClick={() => setEdit({ ...edit, avatar: s })}>{s}</button>)}</div>
          <label className="field"><span>Or use a photo</span><input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) shrink(f).then((avatar) => setEdit({ ...edit, avatar })).catch(fail); }} /></label>
          <div className="rate-row">
            <button type="button" className="btn-primary" onClick={save} disabled={!edit.name.trim()}>Save</button>
            <button type="button" className="btn-ghost" onClick={() => { setEdit(null); setError(""); }}>Cancel</button>
            {edit.id && edit.id !== "main" && <button type="button" className="btn-ghost" onClick={() => remove(edit)}>Remove profile</button>}
          </div>
        </div>
      )}
    </main>
  );
}
