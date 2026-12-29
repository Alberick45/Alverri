export type Source = { id: number; title: string; authors: string; year: string; venue: string; url: string; doi: string; unchecked: number };
export type Finding = { id: number; text: string; source_id: number | null };
export type Board = {
  topic_id: number; title: string; question: string; draft: string;
  sources: Source[]; findings: Finding[];
  imported: { id: number; question: string; finding: string; source_text: string }[];
  latex_installed: boolean;
};
export type PartProps = { board: Board; onChange: () => Promise<void>; onError: (e: unknown) => void };
