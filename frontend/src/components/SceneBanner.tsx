import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

type Scene = "auto" | "calm" | "harmattan" | "rain" | "snow" | "autumn" | "exams";
type Wind = "calm" | "breezy" | "windy";

const snowFlakes = Array.from({ length: 26 }).map((_, i) => ({
  key: i, left: (i * 37) % 100, size: 4 + (i % 6) * 2, dur: 10 + (i % 9) * 2, delay: -1 * (i % 12), drift: (i % 2 === 0 ? 1 : -1) * (18 + (i % 5) * 10), opacity: 0.35 + ((i % 5) * 0.1),
}));
const rainDrops = Array.from({ length: 30 }).map((_, i) => ({ key: i, left: (i * 31) % 100, dur: 1.1 + (i % 5) * 0.2, delay: -1 * (i % 10) * 0.2, len: 10 + (i % 5) * 4 }));
const leaves = Array.from({ length: 14 }).map((_, i) => ({ key: i, left: (i * 29) % 100, dur: 9 + (i % 5) * 2, delay: -1 * (i % 8), drift: 20 + (i % 4) * 15 }));
const dust = Array.from({ length: 34 }).map((_, i) => ({
  key: i,
  left: -20 - (i * 7) % 40,
  top: 6 + (i % 10) * 9,
  dur: 4.2 + (i % 7) * 0.7,
  delay: -1 * (i % 10) * 0.55,
  width: 90 + (i % 6) * 45,
  height: 2 + (i % 3),
  opacity: 0.18 + (i % 5) * 0.07,
  gust: i % 5 === 0,
}));

function pickAuto(country: string, dateStr: string, exam: boolean): Exclude<Scene, "auto"> {
  if (exam) return "exams";
  const d = new Date(dateStr + "T00:00:00");
  const m = isNaN(d.getTime()) ? new Date().getMonth() + 1 : d.getMonth() + 1;
  const c = country.trim().toLowerCase();
  const westAfrica = ["ghana", "nigeria", "senegal", "cote d'ivoire", "ivory coast", "togo", "benin"].some(x => c.includes(x));
  if (westAfrica) return (m >= 11 || m <= 2) ? "harmattan" : "rain";
  if (m === 12 || m <= 2) return "snow";
  if (m >= 9 && m <= 11) return "autumn";
  if (m >= 6 && m <= 8) return "calm";
  return "rain";
}

export function SceneBanner({ title, line, aside }: { title: string; line: string; aside: ReactNode }) {
  const saved = (localStorage.getItem("alverri.scene") as Scene) || "auto";
  const savedCountry = localStorage.getItem("alverri.country") || "Ghana";
  const savedExam = localStorage.getItem("alverri.exam") === "1";
  const savedDate = localStorage.getItem("alverri.date") || new Date().toISOString().slice(0, 10);
  const savedWind = (localStorage.getItem("alverri.wind") as Wind) || "breezy";
  const [scene, setScene] = useState<Scene>(saved);
  const [country, setCountry] = useState(savedCountry);
  const [exam, setExam] = useState(savedExam);
  const [dateStr, setDateStr] = useState(savedDate);
  const [wind, setWind] = useState<Wind>(savedWind);
  const systemReduced = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [reduced, setReduced] = useState(localStorage.getItem("alverri.reducedMotion") === "1" || systemReduced);

  useEffect(() => { localStorage.setItem("alverri.scene", scene); }, [scene]);
  useEffect(() => { localStorage.setItem("alverri.country", country); }, [country]);
  useEffect(() => { localStorage.setItem("alverri.exam", exam ? "1" : "0"); }, [exam]);
  useEffect(() => { localStorage.setItem("alverri.date", dateStr); }, [dateStr]);
  useEffect(() => { localStorage.setItem("alverri.wind", wind); }, [wind]);
  useEffect(() => {
    localStorage.setItem("alverri.reducedMotion", reduced ? "1" : "0");
    document.documentElement.classList.toggle("reduce-motion", reduced);
  }, [reduced]);

  const active = scene === "auto" ? pickAuto(country, dateStr, exam) : scene;
  const label: Record<string, string> = { calm: "Calm day", harmattan: "Harmattan", rain: "Rainy season", snow: "Snowy day", autumn: "Autumn", exams: "Exam season" };
  const windFactor = wind === "calm" ? 1.8 : wind === "windy" ? 0.6 : 1;
  const windLabel: Record<Wind, string> = { calm: "Calm", breezy: "Breezy", windy: "Windy" };

  return (
    <div className={`scene-banner scene-${active} reveal`}>
      <div className="scene-art" aria-hidden="true">
        <div className="scene-sun" />
        <div className="scene-hill h1" /><div className="scene-hill h2" />
        {active === "snow" && <div className="snow-layer">{snowFlakes.map(f => <span key={f.key} className="snowflake" style={{ "--left": `${f.left}%`, "--size": `${f.size}px`, "--dur": `${f.dur}s`, "--delay": `${f.delay}s`, "--drift": `${f.drift}px`, "--opacity": f.opacity } as CSSProperties} />)}</div>}
        {active === "rain" && <div className="rain-layer">{rainDrops.map(d => <span key={d.key} className="raindrop" style={{ "--left": `${d.left}%`, "--dur": `${d.dur}s`, "--delay": `${d.delay}s`, "--len": `${d.len}px` } as CSSProperties} />)}</div>}
        {active === "autumn" && <div className="leaf-layer">{leaves.map(l => <span key={l.key} className="leaf" style={{ "--left": `${l.left}%`, "--dur": `${l.dur}s`, "--delay": `${l.delay}s`, "--drift": `${l.drift}px` } as CSSProperties} />)}</div>}
        {active === "harmattan" && <div className="dust-layer">{dust.map(d => <span key={d.key} className={`dust ${d.gust ? "gust" : ""}`} style={{ left: `${d.left}%`, top: `${d.top}%`, width: `${d.gust ? d.width * 1.5 : d.width}px`, height: `${d.gust ? d.height + 2 : d.height}px`, opacity: d.gust ? Math.min(0.55, d.opacity + 0.18) : d.opacity, animationDuration: `${(d.gust ? d.dur * 0.7 : d.dur) * windFactor}s`, animationDelay: `${d.delay}s` } as CSSProperties} />)}<div className="dust-haze" /></div>}
        {active === "exams" && <div className="exam-sparkles"><span /><span /><span /></div>}
      </div>
      <div className="scene-copy">
        <div className="hero-kicker">{new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} · {label[active]}</div>
        <h1 className="hero-title">{title}</h1>
        <p className="hero-line">{line}</p>
        <details className="scene-settings"><summary>Scene settings</summary>
        <div className="scene-controls">
          <label className="scene-control"><span>Scene</span>
            <select className="input scene-input" value={scene} onChange={(e) => setScene(e.target.value as Scene)}>
              <option value="auto">Auto</option><option value="calm">Calm</option><option value="harmattan">Harmattan</option><option value="rain">Rain</option><option value="snow">Snow</option><option value="autumn">Autumn</option><option value="exams">Exams</option>
            </select>
          </label>
          <label className="scene-control"><span>Country</span><input className="input scene-input" value={country} onChange={(e) => setCountry(e.target.value)} placeholder="e.g. Ghana" /></label>
          <label className="scene-control"><span>Date</span><input className="input scene-input" type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} /></label>
          {active === "harmattan" && <label className="scene-control scene-wind"><span>Wind: {windLabel[wind]}</span><input type="range" min={0} max={2} value={wind === "calm" ? 0 : wind === "windy" ? 2 : 1} onChange={(e) => setWind(["calm","breezy","windy"][Number(e.target.value)] as Wind)} aria-label="Wind speed" /></label>}
          <label className="scene-check"><input type="checkbox" checked={exam} onChange={(e) => setExam(e.target.checked)} /> Exam season</label>
          <label className="scene-check"><input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} /> Reduced motion</label>
          {reduced && <span className="scene-motion-note">Animations paused (reduced motion)</span>}
        </div>
        </details>
      </div>
      <div className="scene-aside">{aside}</div>
    </div>
  );
}
