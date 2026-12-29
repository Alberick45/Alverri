// Reads what a topic has (lessons, answers, book pages) to decide which demonstrations suit it.
import { api } from "../../components/api";
import { parseModel } from "../simplex/solve";

export type Sample = { kind: "example" | "exercise"; page: number; problem: string; solution: string; file: string };
export type Content = { samples: Sample[]; steps: string[][]; tables: string[][][]; model: string | null };

type Text = { kind: string; body: string };

function stepLists(text: string): string[][] {
  return [...text.matchAll(/(?:^\d+\. .+(?:\n|$)){3,}/gm)].map((m) => m[0].trim().split("\n").map((l) => l.replace(/^\d+\. /, "")));
}

function tables(text: string): string[][][] {
  return [...text.matchAll(/(?:^\|.*\|[ \t]*(?:\n|$)){3,}/gm)]
    .map((m) => m[0].trim().split("\n").filter((l) => !/^\|[\s|:-]+\|$/.test(l)).map((l) => l.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim())))
    .filter((t) => t.length > 2 && t[0].length > 1);
}

/** The first linear programme in the text that the drawing tools can actually work with. */
export function findModel(text: string): string | null {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const goal = lines[i].replace(/^\s*(max|min)[a-z]*\.?/i, "$1");
    if (!/^(max|min)\s*z\s*=/i.test(goal)) continue;
    const kept = [goal];
    for (const line of lines.slice(i + 1, i + 12)) {
      if (/(<=|≤)\s*\d/.test(line) && !/(>=|≥)\s*0\s*$/.test(line)) kept.push(line.trim());
      else if (kept.length > 1 && line.trim()) break;
    }
    try { parseModel(kept.join("\n")); return kept.join("\n"); } catch { /* not one the tools can read; look further */ }
  }
  return null;
}

export async function loadContent(topicId: number): Promise<Content> {
  const get = <T,>(path: string) => api<T[]>(path).catch(() => [] as T[]);
  const [samples, lessons, notes] = await Promise.all([
    get<Sample>(`/api/samples/${topicId}`), get<Text>(`/api/web/lessons/${topicId}`), get<Text>(`/api/notes/${topicId}`),
  ]);
  const texts = [...lessons.filter((l) => l.kind === "article"), ...notes.filter((n) => n.kind === "text")].map((t) => t.body);
  const book = samples.map((s) => `${s.problem}\n${s.solution}`);
  return {
    samples,
    // a numbered list of exercises is not a method, so only worked examples count from the book
    steps: [...samples.filter((s) => s.kind === "example").map((s) => s.solution), ...texts].flatMap(stepLists).slice(0, 5),
    tables: texts.flatMap(tables).slice(0, 5),
    model: [...book, ...texts].map(findModel).find((m) => m) ?? null,
  };
}
