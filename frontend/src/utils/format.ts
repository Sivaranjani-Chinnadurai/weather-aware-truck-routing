import type { RiskLevel } from '../types/routing';

export const RISK_COLORS: Record<
  number,
  { hex: string; bg: string; text: string; border: string; label: RiskLevel }
> = {
  0: {
    hex: '#059669',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    label: 'Low',
  },
  1: {
    hex: '#D97706',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    label: 'Moderate',
  },
  2: {
    hex: '#EA580C',
    bg: 'bg-orange-50',
    text: 'text-orange-700',
    border: 'border-orange-200',
    label: 'High',
  },
  3: {
    hex: '#DC2626',
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
    label: 'Severe',
  },
  4: {
    hex: '#A21CAF',
    bg: 'bg-fuchsia-50',
    text: 'text-fuchsia-800',
    border: 'border-fuchsia-200',
    label: 'No Travel',
  },
};

export function getRiskStyle(score: number) {
  return RISK_COLORS[score] ?? RISK_COLORS[0];
}

export function formatDuration(seconds: number): string {
  const totalMins = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours === 0) return `${mins}m`;
  return `${hours}h ${mins.toString().padStart(2, '0')}m`;
}

export function formatEtaTime(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const mins = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${mins}`;
}
