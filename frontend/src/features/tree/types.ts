export type LibraryFolder = { id: number; path: string; added_at: string };
export type LibraryResource = { id: number; path_or_url: string; title: string; hash: string; status: string; indexed_at: string; folder_id: number };
export type SearchHit = { resource_id: number; chunk_id: number; title: string; path_or_url: string; page_or_section: string; snippet: string };
export type Topic = { id: number; title: string; kind: string; course_title: string | null; parent_ids: number[]; children_ids: number[] };
