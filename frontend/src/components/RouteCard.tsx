import React from 'react';
import { AlertTriangle, Award, Clock, CloudRain, Snowflake, Wind } from 'lucide-react';
import type { RouteOption } from '../types/routing';
import { formatDuration, formatEtaTime, getRiskStyle } from '../utils/format';

interface RouteCardProps {
  route: RouteOption;
  selected: boolean;
  onSelect: () => void;
}

export const RouteCard: React.FC<RouteCardProps> = ({ route, selected, onSelect }) => {
  const { summary } = route;
  const maxStyle = getRiskStyle(summary.max_risk_score);
  const totalMi = Math.max(summary.distance_miles, 0.1);

  const segments = [
    { key: 'low', miles: summary.low_miles, color: 'bg-emerald-500', label: 'Low' },
    { key: 'mod', miles: summary.moderate_miles, color: 'bg-amber-400', label: 'Moderate' },
    { key: 'high', miles: summary.high_miles, color: 'bg-orange-500', label: 'High' },
    { key: 'sev', miles: summary.severe_miles, color: 'bg-red-600', label: 'Severe' },
    { key: 'notravel', miles: summary.no_travel_miles, color: 'bg-fuchsia-700', label: 'No Travel' },
  ];

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-xl border p-3 text-left transition ${
        selected
          ? 'border-[#0B3A4A] bg-white shadow-md ring-2 ring-[#0B3A4A]/15'
          : 'border-slate-200 bg-white/90 hover:border-slate-300 hover:bg-white hover:shadow-sm'
      }`}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {route.recommended ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                <Award className="h-3 w-3" />
                Recommended #{route.rank}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                Route #{route.rank}
              </span>
            )}

            {summary.no_travel_miles > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-50 px-2 py-0.5 text-[11px] font-bold text-fuchsia-700 ring-1 ring-fuchsia-200">
                <AlertTriangle className="h-3 w-3" />
                No Travel
              </span>
            )}
          </div>

          <h3 className="mt-1 truncate text-sm font-bold text-slate-900">
            {route.corridor_label}
          </h3>
        </div>

        <span
          className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold ${maxStyle.bg} ${maxStyle.text} ${maxStyle.border}`}
        >
          Peak: {summary.max_risk_level}
        </span>
      </div>

      {/* Distance / Duration / ETA */}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
        <span className="tabular-nums font-mono font-semibold text-slate-900">
          {summary.distance_miles.toFixed(1)} mi
        </span>
        <span className="tabular-nums inline-flex items-center gap-1 font-medium text-slate-700">
          <Clock className="h-3.5 w-3.5 text-[#0B3A4A]" />
          {formatDuration(summary.duration_seconds)}
        </span>
        <span className="text-[11px] text-slate-500">ETA {formatEtaTime(route.eta_iso)}</span>
      </div>

      {/* Proportional Risk Exposure Bar */}
      <div className="mt-2">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
          {segments.map((seg) =>
            seg.miles > 0 ? (
              <div
                key={seg.key}
                style={{ width: `${(seg.miles / totalMi) * 100}%` }}
                title={`${seg.label}: ${seg.miles.toFixed(1)} mi`}
                className={seg.color}
              />
            ) : null
          )}
        </div>
      </div>

      {/* Core Ranking Metrics */}
      <div className="mt-2 grid grid-cols-4 gap-1.5 rounded-lg border border-slate-100 bg-slate-50/90 p-1.5 text-center">
        <div>
          <div className="text-[10px] font-medium text-slate-500">Severe mi</div>
          <div
            className={`tabular-nums font-mono text-xs font-bold ${
              summary.severe_miles > 0 ? 'text-red-600' : 'text-slate-800'
            }`}
          >
            {summary.severe_miles.toFixed(1)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-medium text-slate-500">High mi</div>
          <div
            className={`tabular-nums font-mono text-xs font-bold ${
              summary.high_miles > 0 ? 'text-orange-600' : 'text-slate-800'
            }`}
          >
            {summary.high_miles.toFixed(1)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-medium text-slate-500">Avg Risk</div>
          <div className="tabular-nums font-mono text-xs font-bold text-slate-800">
            {summary.average_risk.toFixed(2)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-medium text-slate-500">No Travel</div>
          <div
            className={`tabular-nums font-mono text-xs font-bold ${
              summary.no_travel_miles > 0 ? 'text-fuchsia-700' : 'text-slate-800'
            }`}
          >
            {summary.no_travel_miles.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Peak Weather Strip & Rationale */}
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-600">
        <span className="tabular-nums inline-flex items-center gap-1">
          <Wind className="h-3 w-3 text-sky-600" />
          {summary.max_wind_mph.toFixed(0)} mph
        </span>
        <span className="tabular-nums inline-flex items-center gap-1">
          <CloudRain className="h-3 w-3 text-blue-600" />
          {summary.max_rain_in_hr.toFixed(2)} in/h
        </span>
        <span className="tabular-nums inline-flex items-center gap-1">
          <Snowflake className="h-3 w-3 text-cyan-600" />
          {summary.max_snow_in_hr.toFixed(2)} in/h
        </span>
      </div>

      <p className="mt-1.5 text-[11px] font-medium leading-snug text-slate-600">
        {route.recommendation_reason}
      </p>
    </button>
  );
};
