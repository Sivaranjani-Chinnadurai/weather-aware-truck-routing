import React, { useMemo, useState } from 'react';
import { CloudRain, Snowflake, Wind } from 'lucide-react';
import type { Checkpoint } from '../types/routing';
import { formatEtaTime, getRiskStyle } from '../utils/format';

interface CheckpointListProps {
  checkpoints: Checkpoint[];
  selectedCheckpointIndex: number | null;
  onSelectCheckpoint: (cp: Checkpoint) => void;
}

export const CheckpointList: React.FC<CheckpointListProps> = ({
  checkpoints,
  selectedCheckpointIndex,
  onSelectCheckpoint,
}) => {
  const [filter, setFilter] = useState<'all' | 'elevated' | 'high_plus'>('all');

  const filtered = useMemo(() => {
    if (filter === 'elevated') return checkpoints.filter((c) => c.risk_score >= 1);
    if (filter === 'high_plus') return checkpoints.filter((c) => c.risk_score >= 2);
    return checkpoints;
  }, [checkpoints, filter]);

  return (
    <div className="flex flex-col space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Checkpoints ({filtered.length}/{checkpoints.length})
        </span>
        <div className="flex gap-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'elevated', label: 'Mod+' },
            { id: 'high_plus', label: 'High+' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                filter === tab.id
                  ? 'bg-[#0B3A4A] text-white'
                  : 'bg-slate-200/70 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
          No checkpoints match this filter on the selected route.
        </div>
      ) : (
        <div className="space-y-1.5">
          {filtered.map((cp) => {
            const style = getRiskStyle(cp.risk_score);
            const isSelected = selectedCheckpointIndex === cp.index;
            return (
              <button
                key={cp.index}
                type="button"
                onClick={() => onSelectCheckpoint(cp)}
                className={`w-full rounded-xl border p-2.5 text-left transition ${
                  isSelected
                    ? 'border-[#0B3A4A] bg-white shadow-sm ring-2 ring-[#0B3A4A]/15'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: style.hex }}
                    />
                    <span className="tabular-nums font-mono text-xs font-bold text-slate-900">
                      Mile {cp.mile_marker.toFixed(1)}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatEtaTime(cp.eta_iso)}
                    </span>
                  </div>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${style.bg} ${style.text} ${style.border}`}
                  >
                    {cp.risk_level}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center gap-3 text-[11px] font-medium text-slate-600">
                  <span className="tabular-nums inline-flex items-center gap-1">
                    <Wind className="h-3 w-3 text-sky-600" />
                    {cp.weather.wind_mph.toFixed(1)} mph
                  </span>
                  <span className="tabular-nums inline-flex items-center gap-1">
                    <CloudRain className="h-3 w-3 text-blue-600" />
                    {cp.weather.rain_in_hr.toFixed(2)} in/h
                  </span>
                  <span className="tabular-nums inline-flex items-center gap-1">
                    <Snowflake className="h-3 w-3 text-cyan-600" />
                    {cp.weather.snow_in_hr.toFixed(2)} in/h
                  </span>
                  <span className="tabular-nums ml-auto font-mono text-slate-500">
                    {cp.weather.temp_f.toFixed(0)}°F
                  </span>
                </div>

                {cp.load_rule_applied && cp.load_rule_note && (
                  <div className="mt-1.5 rounded bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                    Load rule: {cp.load_rule_note}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
