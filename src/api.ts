export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export type Health = { ok: boolean; database: string };

export async function getHealth(signal: AbortSignal): Promise<Health> {
  const response = await fetch(`${API_URL}/api/health`, { signal });
  if (!response.ok) throw new Error(`The server answered ${response.status}`);
  return response.json();
}
