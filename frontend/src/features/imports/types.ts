export type Link = { url: string; why: string };
export type TopicDraft = {
  name: string;
  parents: string[];
  level: string;
  summary: string;
  notes: string[];
  links: Link[];
  questions: { question: string; answer: string }[];
  research: { question: string; finding: string; source: string }[];
  action: "new" | "update" | "duplicate";
  existing_title?: string | null;
  include: boolean;
  merge_into: string;
  cut_off?: boolean;
};
export type Analysis = { format: string; warnings: string[]; topics: TopicDraft[]; duplicate_import: { id: number } | null };
