export type Course = { id: number; title: string; credits: number; status?: string };
export type Stage = "not_started" | "learning" | "solid";
export type Topic = {
  id: number; title: string; kind: "school" | "personal" | "research"; course_id: number | null; course_title: string | null;
  status: string; stage: Stage; mastery: number | null; children_ids: number[]; parent_ids: number[];
};
export type Tree = { topics: Topic[]; hidden: { id: number; title: string; status: string }[] };
export type Resource = { id: number; title: string };

export const STAGES: Record<Stage, { label: string; color: string }> = {
  not_started: { label: "Not started", color: "#d9622b" },
  learning: { label: "Learning", color: "#3940c9" },
  solid: { label: "Solid", color: "#2f9e5f" },
};
