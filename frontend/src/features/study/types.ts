export type Card = { id: number; question: string; answer: string; source_label: string };
export type Material = {
  topic: { id: number; title: string; course_title: string | null };
  notes: { id: number; text: string; source_label: string }[];
  links: { id: number; url: string; why: string }[];
  questions: Card[];
  research: { id: number; question: string; finding: string; source_text: string }[];
  passages: { resource_id: number; title: string; page_or_section: string; text: string; linked: boolean }[];
  progress: { mastery: number; next_review_date: string | null } | null;
  model_ready: boolean;
  family: { parents: { id: number; title: string }[]; children: { id: number; title: string }[] };
};

export const RATINGS = [
  { label: "Missed it", score: 0 },
  { label: "Partly", score: 50 },
  { label: "Got it", score: 100 },
];
