import React from 'react';
import { CloudRain, Flame, Pause, Play, Snowflake, Wind } from 'lucide-react';
import type { CorridorHeatmap, HeatmapMetric } from '../types/routing';
import { formatEtaTime } from '../utils/format';

interface ForecastSliderProps {
  heatmap: CorridorHeatmap;
  sliderHour: number;
  isPlaying: boolean;
  showHeatmap: boolean;
  metric: HeatmapMetric;
  tripDurationHours: number;
  onSliderChange: (hour: number) => void;
  onTogglePlay: () => void;
  onToggleHeatmap: () => void;
  onMetricChange: (metric: HeatmapMetric) => void;
}

const METRICS: { id: HeatmapMetric; label: string; icon: React.ReactNode }[] = [
  { id: 'risk', label: 'Risk', icon: <Flame className="h-3.5 w-3.5" /> },
  { id: 'wind_mph', label: 'Wind', icon: <Wind className="h-3.5 w-3.5" /> },
  { id: 'rain_in', label: 'Rain', icon: <CloudRain className="h-3.5 w-3.5" /> },
  { id: 'snow_in', label: 'Snow', icon: <Snowflake className="h-3.5 w-3.5" /> },
];

const METRIC_SCALES: Record<
  HeatmapMetric,
  { title: string; labels: [string, string, string, string, string] }
> = {
  risk: {
    title: 'Weather Risk Intensity',
    labels: ['Low', 'Moderate', 'High', 'Severe', 'No Travel'],
  },
  wind_mph: {
    title: 'Wind Speed (mph)',
    labels: ['<15', '25', '35', '45', '55+ mph'],
  },
  rain_in: {
    title: 'Rain Rate (in/hr)',
    labels: ['0.00', '0.10', '0.25', '0.50', '1.0+ in/h'],
  },
  snow_in: {
    title: 'Snow Rate (in/hr)',
    labels: ['0.0', '0.5', '1.0', '2.0', '3.0+ in/h'],
  },
};

export const ForecastSlider: React.FC<ForecastSliderProps> = ({
  heatmap,
  sliderHour,
  isPlaying,
  showHeatmap,
  metric,
  tripDurationHours,
  onSliderChange,
  onTogglePlay,
  onToggleHeatmap,
  onMetricChange,
}) => {
  const frame = heatmap.frames[sliderHour] ?? heatmap.frames[0];
  if (!frame) return null;

  const peakWind = frame.wind_mph.length ? Math.max(...frame.wind_mph) : 0;
  const peakRain = frame.rain_in.length ? Math.max(...frame.rain_in) : 0;
  const peakSnow = frame.snow_in.length ? Math.max(...frame.snow_in) : 0;
  const arrivalMarkerPct = Math.min(100, Math.max(0, (tripDurationHours / 48) * 100));
  const scale = METRIC_SCALES[metric];

  const clearNotice =
    showHeatmap && metric === 'rain_in' && peakRain === 0
      ? 'Clear — no rain along corridor at this hour'
      : showHeatmap && metric === 'snow_in' && peakSnow === 0
      ? 'Clear — no snow along corridor at this hour'
      : null;

  return (
    <div className="pointer-events-auto w-full max-w-3xl rounded-2xl border border-slate-200/95 bg-white/95 px-4 py-3 text-slate-900 shadow-xl backdrop-blur-md">
      {/* Top row: timestamp + metric pills + heatmap toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause 48h forecast animation' : 'Play 48h forecast animation'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B3A4A] text-white shadow transition hover:bg-[#082B37]"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums text-xs font-bold text-slate-900">
                0–48h Corridor Forecast: +{frame.hour_offset}h
              </span>
              <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-semibold text-[#0B3A4A] ring-1 ring-teal-200">
                {formatEtaTime(frame.timestamp)}
              </span>
              {tripDurationHours > 0 && tripDurationHours <= 48 && (
                <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  Trip ETA +{tripDurationHours.toFixed(1)}h
                </span>
              )}
            </div>
            <div className="tabular-nums mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500">
              <span>Corridor Peak:</span>
              <span className="font-semibold text-slate-800">{peakWind.toFixed(0)} mph wind</span>
              <span className="font-semibold text-slate-800">{peakRain.toFixed(2)} in/h rain</span>
              <span className="font-semibold text-slate-800">{peakSnow.toFixed(2)} in/h snow</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            {METRICS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onMetricChange(m.id)}
                className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  metric === m.id
                    ? 'bg-white text-[#0B3A4A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.icon}
                <span className="hidden sm:inline">{m.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleHeatmap}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
              showHeatmap
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-slate-100 text-slate-500'
            }`}
          >
            Heatmap {showHeatmap ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Clear Heatmap Scale Legend (hover map zones for exact numbers) */}
      {showHeatmap && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {scale.title}:
            </span>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-600">
              <span>{scale.labels[0]}</span>
              <div
                className="h-2 w-28 rounded-full sm:w-36"
                style={{
                  background:
                    'linear-gradient(90deg, #10b981 0%, #f59e0b 35%, #f97316 60%, #dc2626 82%, #a21caf 100%)',
                }}
              />
              <span>{scale.labels[4]}</span>
            </div>
          </div>
          <span className="text-[10px] font-medium text-slate-500">
            {clearNotice ?? 'Hover any shaded zone on the map for exact readings'}
          </span>
        </div>
      )}

      {/* Slider track */}
      <div className="relative mt-2">
        {tripDurationHours > 0 && tripDurationHours <= 48 && (
          <div
            style={{ left: `${arrivalMarkerPct}%` }}
            title={`Selected route ETA (+${tripDurationHours.toFixed(1)}h)`}
            className="pointer-events-none absolute top-1.5 z-10 -translate-x-1/2"
          >
            <div className="h-3.5 w-1 rounded-full bg-emerald-600 ring-2 ring-white" />
          </div>
        )}

        <input
          type="range"
          min={0}
          max={Math.max(0, heatmap.frames.length - 1)}
          step={1}
          value={sliderHour}
          onChange={(e) => onSliderChange(Number(e.target.value))}
          className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-[#0B3A4A]"
        />

        <div className="tabular-nums mt-1 flex justify-between text-[10px] font-semibold text-slate-500">
          <span>0h (Depart)</span>
          <span>+12h</span>
          <span>+24h</span>
          <span>+36h</span>
          <span>+48h</span>
        </div>
      </div>
    </div>
  );
};
