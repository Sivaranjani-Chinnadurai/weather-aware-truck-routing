import type { AnalyzeRoutesRequest, AnalyzeRoutesResponse, GeocodePlace } from '../types/routing';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function parseErrorMessage(resp: Response): Promise<string> {
  try {
    const data = await resp.json();
    if (typeof data?.detail === 'string') return data.detail;
    if (data?.errors) {
      const firstKey = Object.keys(data.errors)[0];
      const msg = data.errors[firstKey];
      return Array.isArray(msg) ? String(msg[0]) : String(msg);
    }
  } catch {
    // ignore JSON parse error
  }
  if (resp.status === 404) {
    return `API endpoint not found (404) at ${resp.url}. Ensure the Django backend is running on port 8010.`;
  }
  return `Request failed (${resp.status})`;
}

export async function geocodePlaces(query: string, signal?: AbortSignal): Promise<GeocodePlace[]> {
  if (query.trim().length < 2) return [];
  const url = `${API_BASE}/api/geocode/?q=${encodeURIComponent(query.trim())}&limit=6`;
  const resp = await fetch(url, { signal });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp));
  }
  const data = await resp.json();
  return Array.isArray(data?.results) ? data.results : [];
}

export async function analyzeTruckRoutes(
  payload: AnalyzeRoutesRequest,
  signal?: AbortSignal
): Promise<AnalyzeRoutesResponse> {
  const resp = await fetch(`${API_BASE}/api/routes/analyze/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp));
  }

  return (await resp.json()) as AnalyzeRoutesResponse;
}
