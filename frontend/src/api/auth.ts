import type { AuthResponse, DriverUser, ProfileResponse, SavedTrip } from '../types/auth';
import type { SampleIntervalMiles } from '../types/routing';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_STORAGE_KEY = 'spotter_auth_token';

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function extractError(resp: Response): Promise<string> {
  try {
    const data = await resp.json();
    if (data?.errors && typeof data.errors === 'object') {
      const firstKey = Object.keys(data.errors)[0];
      const msg = data.errors[firstKey];
      if (Array.isArray(msg) && msg.length > 0) return `${firstKey}: ${msg[0]}`;
      if (typeof msg === 'string') return `${firstKey}: ${msg}`;
    }
    if (typeof data?.detail === 'string') return data.detail;
  } catch {
    // ignore JSON error
  }
  if (resp.status === 404) {
    return `API endpoint not found (404) at ${resp.url}. Ensure the Django backend is running on port 8010.`;
  }
  return `Request failed (${resp.status})`;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  full_name?: string;
  company_name?: string;
  cdl_number?: string;
  home_base?: string;
  default_load_weight_lb?: number;
  preferred_sample_interval?: SampleIntervalMiles;
}

export async function registerDriver(payload: RegisterPayload): Promise<AuthResponse> {
  const resp = await fetch(`${API_BASE}/api/auth/register/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error(await extractError(resp));
  return (await resp.json()) as AuthResponse;
}

export async function loginDriver(identifier: string, password: string): Promise<AuthResponse> {
  const resp = await fetch(`${API_BASE}/api/auth/login/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  if (!resp.ok) throw new Error(await extractError(resp));
  return (await resp.json()) as AuthResponse;
}

export async function logoutDriver(token: string): Promise<void> {
  await fetch(`${API_BASE}/api/auth/logout/`, {
    method: 'POST',
    headers: { Authorization: `Token ${token}` },
  }).catch(() => {});
}

export async function fetchDriverProfile(token: string): Promise<ProfileResponse> {
  const resp = await fetch(`${API_BASE}/api/auth/profile/`, {
    headers: { Authorization: `Token ${token}` },
  });
  if (!resp.ok) throw new Error(await extractError(resp));
  return (await resp.json()) as ProfileResponse;
}

export async function updateDriverProfile(
  token: string,
  payload: Partial<
    Pick<
      DriverUser,
      | 'email'
      | 'full_name'
      | 'company_name'
      | 'cdl_number'
      | 'home_base'
      | 'default_load_weight_lb'
      | 'preferred_sample_interval'
    >
  >
): Promise<ProfileResponse> {
  const resp = await fetch(`${API_BASE}/api/auth/profile/`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Token ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error(await extractError(resp));
  return (await resp.json()) as ProfileResponse;
}

export interface SaveTripPayload {
  origin_label: string;
  origin_lat: number;
  origin_lng: number;
  destination_label: string;
  destination_lat: number;
  destination_lng: number;
  load_weight_lb: number;
  sample_interval_miles: SampleIntervalMiles;
  recommended_corridor: string;
  recommended_risk_level: string;
  distance_miles: number;
  duration_seconds: number;
}

export async function saveDriverTrip(
  token: string,
  payload: SaveTripPayload
): Promise<SavedTrip> {
  const resp = await fetch(`${API_BASE}/api/auth/trips/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Token ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error(await extractError(resp));
  const data = await resp.json();
  return data.trip as SavedTrip;
}

export async function deleteDriverTrip(token: string, tripId: number): Promise<void> {
  const resp = await fetch(`${API_BASE}/api/auth/trips/${tripId}/`, {
    method: 'DELETE',
    headers: { Authorization: `Token ${token}` },
  });
  if (!resp.ok) throw new Error(await extractError(resp));
}
