import { profileId } from "./profile";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const who = profileId();
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...(who ? { "X-Alverri-Profile": who } : {}), ...(init?.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { detail?: string }).detail || `Request failed (${res.status})`);
  return body as T;
}

export const post = <T,>(path: string, data?: unknown) => api<T>(path, { method: "POST", body: data === undefined ? undefined : JSON.stringify(data) });
