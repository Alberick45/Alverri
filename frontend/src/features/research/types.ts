export type Source = { id: number; title: string; authors: string; year: string; venue: string; url: string; doi: string; unchecked: number; preview?: { title: string; about: string; image: string } | null };
export type Finding = {
  id: number; text: string; source_id: number | null;
  title: string; preview: string; shown: string; file: string; minutes: number; keywords: string[];
};
export const fileUrl = (place: string) => `/api/research/file?path=${encodeURIComponent(place)}`;
export const isPicture = (place: string) => /\.(png|jpe?g|gif|webp)$/i.test(place);
export type Board = {
  topic_id: number; title: string; question: string; draft: string;
  sources: Source[]; findings: Finding[];
  imported: { id: number; question: string; finding: string; source_text: string }[];
  latex_installed: boolean;
};
export type PartProps = { board: Board; onChange: () => Promise<void>; onError: (e: unknown) => void };
