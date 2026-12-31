import { useEffect, useState } from "react";

export type Theme = "dark" | "light";

export const isReducedMotion = () =>
  localStorage.getItem("alverri.reducedMotion") === "1" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("alverri.theme") === "light" ? "light" : "dark"));
  useEffect(() => {
    localStorage.setItem("alverri.theme", theme);
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return [theme, () => setTheme((t) => (t === "dark" ? "light" : "dark"))];
}

/** YYYY-MM-DD in local time (toISOString would shift the day near midnight). */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
