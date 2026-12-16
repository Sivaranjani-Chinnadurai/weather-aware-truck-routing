import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, MapPin, X } from 'lucide-react';
import { geocodePlaces } from '../api/client';
import type { EndpointCoords, GeocodePlace } from '../types/routing';

interface LocationInputProps {
  label: string;
  placeholder: string;
  value: string;
  selectedCoords: EndpointCoords | null;
  accentColor: 'emerald' | 'rose';
  rightSlot?: React.ReactNode;
  onChangeText: (text: string) => void;
  onSelectPlace: (label: string, coords: EndpointCoords | null) => void;
}

export const LocationInput: React.FC<LocationInputProps> = ({
  label,
  placeholder,
  value,
  selectedCoords,
  accentColor,
  rightSlot,
  onChangeText,
  onSelectPlace,
}) => {
  const [suggestions, setSuggestions] = useState<GeocodePlace[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const trimmed = value.trim();
    if (trimmed.length < 2 || selectedCoords) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await geocodePlaces(trimmed, controller.signal);
        setSuggestions(res);
        setOpen(res.length > 0);
        setActiveIndex(-1);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSuggestions([]);
        }
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, selectedCoords]);

  const handleChoose = (place: GeocodePlace) => {
    skipNextFetchRef.current = true;
    onSelectPlace(place.label, { lat: place.lat, lng: place.lng, label: place.label });
    setSuggestions([]);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      handleChoose(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const dotClass =
    accentColor === 'emerald'
      ? 'bg-emerald-500 ring-2 ring-emerald-500/20'
      : 'bg-rose-500 ring-2 ring-rose-500/20';

  return (
    <div ref={containerRef} className="relative">
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {label}
          </label>
          {selectedCoords && (
            <span className="inline-flex items-center gap-0.5 rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700">
              <CheckCircle2 className="h-2.5 w-2.5" />
              Pinned
            </span>
          )}
        </div>
        {rightSlot}
      </div>

      <div className="relative flex items-center">
        <span className={`pointer-events-none absolute left-3 h-2.5 w-2.5 rounded-full ${dotClass}`} />
        <input
          type="text"
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            onChangeText(e.target.value);
            if (selectedCoords) {
              onSelectPlace(e.target.value, null);
            }
          }}
          onFocus={() => {
            if (suggestions.length > 0 && !selectedCoords) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-8 text-xs font-medium text-slate-900 placeholder-slate-400 shadow-sm outline-none transition focus:border-[#0B3A4A] focus:ring-2 focus:ring-[#0B3A4A]/15"
        />
        <div className="absolute right-2.5 flex items-center">
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0B3A4A]" />
          ) : value ? (
            <button
              type="button"
              aria-label={`Clear ${label}`}
              onClick={() => {
                onSelectPlace('', null);
                setSuggestions([]);
                setOpen(false);
              }}
              className="rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {open && suggestions.length > 0 && (
        <ul className="custom-scrollbar absolute z-50 mt-1 max-h-52 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-xl">
          {suggestions.map((place, idx) => (
            <li key={place.id}>
              <button
                type="button"
                onClick={() => handleChoose(place)}
                className={`flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left text-xs transition ${
                  idx === activeIndex
                    ? 'bg-teal-50 text-[#0B3A4A]'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="leading-snug">{place.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
