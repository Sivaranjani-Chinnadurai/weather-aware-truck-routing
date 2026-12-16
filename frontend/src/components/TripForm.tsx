import React from 'react';
import { ArrowUpDown, Calendar, Clock, Loader2, Navigation, Scale } from 'lucide-react';
import type { EndpointCoords, SampleIntervalMiles } from '../types/routing';
import { LocationInput } from './LocationInput';

export interface TripPreset {
  name: string;
  origin: string;
  originCoords: EndpointCoords;
  destination: string;
  destinationCoords: EndpointCoords;
}

export const CORRIDOR_PRESETS: TripPreset[] = [
  {
    name: 'Chicago → Denver',
    origin: 'Chicago, Illinois, United States',
    originCoords: { lat: 41.8781, lng: -87.6298, label: 'Chicago, IL' },
    destination: 'Denver, Colorado, United States',
    destinationCoords: { lat: 39.7392, lng: -104.9903, label: 'Denver, CO' },
  },
  {
    name: 'Seattle → Salt Lake',
    origin: 'Seattle, Washington, United States',
    originCoords: { lat: 47.6062, lng: -122.3321, label: 'Seattle, WA' },
    destination: 'Salt Lake City, Utah, United States',
    destinationCoords: { lat: 40.7608, lng: -111.891, label: 'Salt Lake City, UT' },
  },
  {
    name: 'Buffalo → Boston',
    origin: 'Buffalo, New York, United States',
    originCoords: { lat: 42.8864, lng: -78.8784, label: 'Buffalo, NY' },
    destination: 'Boston, Massachusetts, United States',
    destinationCoords: { lat: 42.3601, lng: -71.0589, label: 'Boston, MA' },
  },
  {
    name: 'Dallas → Atlanta',
    origin: 'Dallas, Texas, United States',
    originCoords: { lat: 32.7767, lng: -96.797, label: 'Dallas, TX' },
    destination: 'Atlanta, Georgia, United States',
    destinationCoords: { lat: 33.749, lng: -84.388, label: 'Atlanta, GA' },
  },
];

interface TripFormProps {
  originText: string;
  destinationText: string;
  originCoords: EndpointCoords | null;
  destinationCoords: EndpointCoords | null;
  departureDate: string;
  departureTime: string;
  loadWeightLb: string;
  sampleInterval: SampleIntervalMiles;
  loading: boolean;
  onOriginChange: (text: string, coords?: EndpointCoords | null) => void;
  onDestinationChange: (text: string, coords?: EndpointCoords | null) => void;
  onSwapEndpoints: () => void;
  onDepartureDateChange: (val: string) => void;
  onDepartureTimeChange: (val: string) => void;
  onLoadWeightChange: (val: string) => void;
  onSampleIntervalChange: (val: SampleIntervalMiles) => void;
  onApplyPreset: (preset: TripPreset) => void;
  onSubmit: (e: React.FormEvent) => void;
}

const SAMPLE_INTERVALS: SampleIntervalMiles[] = [10, 25, 50];

export const TripForm: React.FC<TripFormProps> = ({
  originText,
  destinationText,
  originCoords,
  destinationCoords,
  departureDate,
  departureTime,
  loadWeightLb,
  sampleInterval,
  loading,
  onOriginChange,
  onDestinationChange,
  onSwapEndpoints,
  onDepartureDateChange,
  onDepartureTimeChange,
  onLoadWeightChange,
  onSampleIntervalChange,
  onApplyPreset,
  onSubmit,
}) => {
  const numericWeight = loadWeightLb === '' ? null : Number(loadWeightLb);
  const loadRuleSummary =
    numericWeight === null || Number.isNaN(numericWeight)
      ? 'Enter trailer load weight (lb) to apply wind-load thresholds.'
      : numericWeight > 40000
      ? 'Load >40k lb: 35–44 mph → Severe · 45+ mph → No Travel'
      : numericWeight > 30000
      ? 'Load >30k lb: 45–54 mph wind escalates to No Travel'
      : 'Standard load (≤30k lb): ≥55 mph wind → No Travel';

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      {/* Quick corridor presets (fills Origin & Destination only) */}
      <div>
        <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Quick Fill Corridors
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {CORRIDOR_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => onApplyPreset(preset)}
              className="truncate rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-left text-[11px] font-semibold text-slate-700 transition hover:border-[#0B3A4A]/40 hover:bg-teal-50/70 hover:text-[#0B3A4A]"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Origin / Destination */}
      <div className="space-y-2">
        <LocationInput
          label="Origin"
          placeholder="Enter origin city or address"
          value={originText}
          selectedCoords={originCoords}
          accentColor="emerald"
          rightSlot={
            <button
              type="button"
              onClick={onSwapEndpoints}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[#0B3A4A] transition hover:bg-slate-100"
            >
              <ArrowUpDown className="h-3 w-3" />
              Swap
            </button>
          }
          onChangeText={(txt) => onOriginChange(txt)}
          onSelectPlace={(lbl, coords) => onOriginChange(lbl, coords)}
        />

        <LocationInput
          label="Destination"
          placeholder="Enter destination city or address"
          value={destinationText}
          selectedCoords={destinationCoords}
          accentColor="rose"
          onChangeText={(txt) => onDestinationChange(txt)}
          onSelectPlace={(lbl, coords) => onDestinationChange(lbl, coords)}
        />
      </div>

      {/* Separate Departure Date & Departure Time */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <Calendar className="h-3 w-3 text-[#0B3A4A]" />
            Departure Date *
          </label>
          <input
            type="date"
            required
            value={departureDate}
            onChange={(e) => onDepartureDateChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 shadow-sm outline-none transition focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <Clock className="h-3 w-3 text-[#0B3A4A]" />
            Departure Time *
          </label>
          <input
            type="time"
            required
            value={departureTime}
            onChange={(e) => onDepartureTimeChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 shadow-sm outline-none transition focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
          />
        </div>
      </div>

      {/* Load Weight */}
      <div>
        <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <Scale className="h-3 w-3 text-amber-600" />
          Load Weight (lb) *
        </label>
        <input
          type="number"
          min={0}
          max={200000}
          step={500}
          required
          placeholder="e.g. 42000"
          value={loadWeightLb}
          onChange={(e) => onLoadWeightChange(e.target.value)}
          className="tabular-nums w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 placeholder-slate-400 shadow-sm outline-none transition focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
        />
        <p className="mt-1 text-[11px] font-medium text-slate-500">{loadRuleSummary}</p>
      </div>

      {/* Sampling Interval */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Weather Sampling
          </span>
          <span className="text-[11px] font-medium text-slate-400">ETA-synchronized</span>
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
          {SAMPLE_INTERVALS.map((mi) => {
            const active = sampleInterval === mi;
            return (
              <button
                key={mi}
                type="button"
                onClick={() => onSampleIntervalChange(mi)}
                className={`rounded-md py-1 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0B3A4A] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                Every {mi} mi
              </button>
            );
          })}
        </div>
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B3A4A] px-4 py-2.5 text-xs font-bold tracking-wide text-white shadow-md shadow-[#0B3A4A]/20 transition hover:bg-[#082B37] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Analyzing Routes &amp; Weather...
          </>
        ) : (
          <>
            <Navigation className="h-4 w-4" />
            Analyze Safest Routes
          </>
        )}
      </button>
    </form>
  );
};
