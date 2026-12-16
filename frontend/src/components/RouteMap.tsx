import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { LocateFixed, Moon, Sun } from 'lucide-react';
import type {
  AnalyzeRoutesResponse,
  Checkpoint,
  HeatmapMetric,
  RouteOption,
} from '../types/routing';
import { formatEtaTime, getRiskStyle } from '../utils/format';

interface RouteMapProps {
  analysis: AnalyzeRoutesResponse | null;
  selectedRouteId: string | null;
  selectedCheckpoint: Checkpoint | null;
  sliderHour: number;
  showHeatmap: boolean;
  heatmapMetric: HeatmapMetric;
  onSelectRoute: (routeId: string) => void;
  onSelectCheckpoint: (cp: Checkpoint) => void;
}

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';

const EMPTY_FC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

const RISK_MATCH_EXPRESSION: maplibregl.ExpressionSpecification = [
  'match',
  ['get', 'risk_score'],
  0,
  '#059669',
  1,
  '#D97706',
  2,
  '#EA580C',
  3,
  '#DC2626',
  4,
  '#A21CAF',
  '#0284C7',
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSelectedRiskSegments(route: RouteOption): GeoJSON.FeatureCollection {
  const coords = route.geometry.coordinates;
  if (coords.length < 2) return EMPTY_FC;

  const cps = route.checkpoints;
  if (cps.length === 0) {
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { risk_score: 0 },
          geometry: { type: 'LineString', coordinates: coords },
        },
      ],
    };
  }

  const totalCoords = coords.length;
  const totalDist = Math.max(route.summary.distance_miles, 0.01);
  const features: GeoJSON.Feature[] = [];

  let prevIdx = 0;
  for (let i = 0; i < cps.length; i++) {
    const nextCpMile =
      i < cps.length - 1 ? (cps[i].mile_marker + cps[i + 1].mile_marker) / 2 : totalDist;
    const endIdx =
      i === cps.length - 1
        ? totalCoords - 1
        : Math.min(
            totalCoords - 1,
            Math.max(prevIdx + 1, Math.round((nextCpMile / totalDist) * (totalCoords - 1)))
          );

    if (endIdx > prevIdx) {
      features.push({
        type: 'Feature',
        properties: { risk_score: cps[i].risk_score },
        geometry: {
          type: 'LineString',
          coordinates: coords.slice(prevIdx, endIdx + 1),
        },
      });
      prevIdx = endIdx;
    }
  }

  return { type: 'FeatureCollection', features };
}

function interpolateTruckPosition(
  route: RouteOption | undefined,
  sliderHour: number
): [number, number] | null {
  if (!route || route.checkpoints.length === 0) return null;
  const targetSeconds = sliderHour * 3600;
  const cps = route.checkpoints;

  if (targetSeconds <= cps[0].eta_seconds) {
    return [cps[0].lng, cps[0].lat];
  }
  const last = cps[cps.length - 1];
  if (targetSeconds >= last.eta_seconds) {
    return [last.lng, last.lat];
  }

  for (let i = 0; i < cps.length - 1; i++) {
    const a = cps[i];
    const b = cps[i + 1];
    if (a.eta_seconds <= targetSeconds && targetSeconds <= b.eta_seconds) {
      const span = b.eta_seconds - a.eta_seconds;
      const t = span > 0 ? (targetSeconds - a.eta_seconds) / span : 0;
      return [a.lng + t * (b.lng - a.lng), a.lat + t * (b.lat - a.lat)];
    }
  }
  return [last.lng, last.lat];
}

function normalizeHeatmapWeight(metric: HeatmapMetric, rawValue: number): number {
  if (metric === 'risk') return Math.max(0.28, Math.min(1.0, rawValue));
  if (metric === 'wind_mph') return Math.max(0.18, Math.min(1.0, rawValue / 50));
  if (metric === 'rain_in') return rawValue > 0 ? Math.max(0.28, Math.min(1.0, rawValue / 0.5)) : 0;
  if (metric === 'snow_in') return rawValue > 0 ? Math.max(0.28, Math.min(1.0, rawValue / 1.5)) : 0;
  return rawValue;
}

export const RouteMap: React.FC<RouteMapProps> = ({
  analysis,
  selectedRouteId,
  selectedCheckpoint,
  sliderHour,
  showHeatmap,
  heatmapMetric,
  onSelectRoute,
  onSelectCheckpoint,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const hoverPopupRef = useRef<maplibregl.Popup | null>(null);
  const [styleRevision, setStyleRevision] = useState(0);
  const [darkBasemap, setDarkBasemap] = useState(false);
  const appliedBasemapRef = useRef(false);

  const selectedRoute = useMemo(() => {
    if (!analysis) return undefined;
    return analysis.routes.find((r) => r.route_id === selectedRouteId) ?? analysis.routes[0];
  }, [analysis, selectedRouteId]);

  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;
  const onSelectCheckpointRef = useRef(onSelectCheckpoint);
  onSelectCheckpointRef.current = onSelectCheckpoint;
  const selectedRouteRef = useRef(selectedRoute);
  selectedRouteRef.current = selectedRoute;

  const openCheckpointPopup = useCallback((cp: Checkpoint, map: maplibregl.Map) => {
    popupRef.current?.remove();
    const style = getRiskStyle(cp.risk_score);
    const reasonsHtml = cp.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('');
    const html = `
      <div style="min-width:230px;font-family:'Plus Jakarta Sans',Inter,sans-serif;font-size:12px;color:#0f172a;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
          <strong style="font-size:13px;">Mile ${cp.mile_marker.toFixed(1)}</strong>
          <span style="background:${style.hex}18;color:${style.hex};border:1px solid ${style.hex}55;padding:2px 8px;border-radius:999px;font-weight:700;font-size:11px;">
            ${escapeHtml(cp.risk_level)}
          </span>
        </div>
        <div style="color:#64748b;font-size:11px;margin-bottom:8px;">ETA: ${escapeHtml(formatEtaTime(cp.eta_iso))}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;background:#f8fafc;border:1px solid #e2e8f0;padding:6px 8px;border-radius:8px;margin-bottom:6px;font-size:11px;">
          <div>Wind: <strong>${cp.weather.wind_mph.toFixed(1)} mph</strong></div>
          <div>Gusts: <strong>${cp.weather.wind_gusts_mph.toFixed(1)} mph</strong></div>
          <div>Rain: <strong>${cp.weather.rain_in_hr.toFixed(2)} in/h</strong></div>
          <div>Snow: <strong>${cp.weather.snow_in_hr.toFixed(2)} in/h</strong></div>
          <div>Temp: <strong>${cp.weather.temp_f.toFixed(0)}°F</strong></div>
        </div>
        <ul style="margin:0;padding-left:14px;color:#334155;font-size:11px;line-height:1.45;">${reasonsHtml}</ul>
      </div>
    `;

    popupRef.current = new maplibregl.Popup({ offset: 12, maxWidth: '300px' })
      .setLngLat([cp.lng, cp.lat])
      .setHTML(html)
      .addTo(map);
  }, []);

  const ensureOverlayLayers = useCallback((map: maplibregl.Map) => {
    if (!map.getSource('weather-heatmap')) {
      map.addSource('weather-heatmap', { type: 'geojson', data: EMPTY_FC });
    }
    if (!map.getSource('routes-unselected')) {
      map.addSource('routes-unselected', { type: 'geojson', data: EMPTY_FC });
    }
    if (!map.getSource('routes-selected-segments')) {
      map.addSource('routes-selected-segments', { type: 'geojson', data: EMPTY_FC });
    }
    if (!map.getSource('checkpoints')) {
      map.addSource('checkpoints', { type: 'geojson', data: EMPTY_FC });
    }
    if (!map.getSource('endpoints')) {
      map.addSource('endpoints', { type: 'geojson', data: EMPTY_FC });
    }
    if (!map.getSource('truck-position')) {
      map.addSource('truck-position', { type: 'geojson', data: EMPTY_FC });
    }

    if (!map.getLayer('weather-heatmap-layer')) {
      map.addLayer({
        id: 'weather-heatmap-layer',
        type: 'heatmap',
        source: 'weather-heatmap',
        paint: {
          'heatmap-weight': ['get', 'weight'],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 2, 0.9, 6, 1.35, 10, 1.8],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 2, 26, 5, 44, 8, 68, 11, 90],
          'heatmap-opacity': 0.65,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(15, 23, 42, 0)',
            0.12,
            'rgba(16, 185, 129, 0.35)',
            0.35,
            'rgba(245, 158, 11, 0.58)',
            0.6,
            'rgba(249, 115, 22, 0.78)',
            0.82,
            'rgba(220, 38, 38, 0.88)',
            1.0,
            'rgba(162, 28, 175, 0.94)',
          ],
        },
      });
    }

    if (!map.getLayer('weather-heatmap-probe')) {
      map.addLayer({
        id: 'weather-heatmap-probe',
        type: 'circle',
        source: 'weather-heatmap',
        paint: {
          'circle-radius': 18,
          'circle-color': '#0f172a',
          'circle-opacity': 0.01,
        },
      });
    }

    if (!map.getLayer('routes-unselected-casing')) {
      map.addLayer({
        id: 'routes-unselected-casing',
        type: 'line',
        source: 'routes-unselected',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': 6,
          'line-opacity': 0.75,
        },
      });
    }

    if (!map.getLayer('routes-unselected-line')) {
      map.addLayer({
        id: 'routes-unselected-line',
        type: 'line',
        source: 'routes-unselected',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#64748b',
          'line-width': 3.5,
          'line-opacity': 0.88,
          'line-dasharray': [2, 1.4],
        },
      });
    }

    if (!map.getLayer('routes-selected-casing')) {
      map.addLayer({
        id: 'routes-selected-casing',
        type: 'line',
        source: 'routes-selected-segments',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#0B3A4A',
          'line-width': 9,
          'line-opacity': 0.92,
        },
      });
    }

    if (!map.getLayer('routes-selected-line')) {
      map.addLayer({
        id: 'routes-selected-line',
        type: 'line',
        source: 'routes-selected-segments',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': RISK_MATCH_EXPRESSION,
          'line-width': 5.5,
          'line-opacity': 1,
        },
      });
    }

    if (!map.getLayer('checkpoints-circle')) {
      map.addLayer({
        id: 'checkpoints-circle',
        type: 'circle',
        source: 'checkpoints',
        paint: {
          'circle-radius': ['case', ['>=', ['get', 'risk_score'], 3], 7.5, 5.5],
          'circle-color': RISK_MATCH_EXPRESSION,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
          'circle-opacity': 1,
        },
      });
    }

    if (!map.getLayer('endpoints-circle')) {
      map.addLayer({
        id: 'endpoints-circle',
        type: 'circle',
        source: 'endpoints',
        paint: {
          'circle-radius': 9,
          'circle-color': ['match', ['get', 'kind'], 'origin', '#059669', '#E11D48'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 3,
        },
      });
    }

    if (!map.getLayer('truck-position-halo')) {
      map.addLayer({
        id: 'truck-position-halo',
        type: 'circle',
        source: 'truck-position',
        paint: {
          'circle-radius': 13,
          'circle-color': '#0284c7',
          'circle-opacity': 0.28,
        },
      });
    }

    if (!map.getLayer('truck-position-dot')) {
      map.addLayer({
        id: 'truck-position-dot',
        type: 'circle',
        source: 'truck-position',
        paint: {
          'circle-radius': 6.5,
          'circle-color': '#0284c7',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.5,
        },
      });
    }
  }, []);

  // Initialize MapLibre with OpenFreeMap (immune to React 18 StrictMode double-mount)
  useEffect(() => {
    if (!containerRef.current) return;

    appliedBasemapRef.current = darkBasemap;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: darkBasemap ? STYLE_DARK : STYLE_LIGHT,
      center: [-96.5, 39.5],
      zoom: 4,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

    const handleStyleReady = () => {
      try {
        ensureOverlayLayers(map);
        setStyleRevision((r) => r + 1);
      } catch {
        // Style still initializing; next load/style.load event will attach layers
      }
    };

    map.on('load', handleStyleReady);
    map.on('style.load', handleStyleReady);

    map.on('click', 'routes-unselected-line', (e) => {
      const rid = e.features?.[0]?.properties?.route_id;
      if (typeof rid === 'string') {
        onSelectRouteRef.current(rid);
      }
    });

    map.on('mouseenter', 'routes-unselected-line', () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'routes-unselected-line', () => {
      map.getCanvas().style.cursor = '';
    });

    map.on('click', 'checkpoints-circle', (e) => {
      const rawIdx = e.features?.[0]?.properties?.index;
      const idx = rawIdx !== undefined ? Number(rawIdx) : NaN;
      const route = selectedRouteRef.current;
      if (!Number.isNaN(idx) && route) {
        const cp = route.checkpoints.find((c) => c.index === idx);
        if (cp) {
          onSelectCheckpointRef.current(cp);
          openCheckpointPopup(cp, map);
        }
      }
    });

    map.on('mouseenter', 'checkpoints-circle', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const props = e.features?.[0]?.properties;
      const geom = e.features?.[0]?.geometry as GeoJSON.Point | undefined;
      if (!props || !geom) return;

      hoverPopupRef.current?.remove();
      hoverPopupRef.current = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 10,
      })
        .setLngLat(geom.coordinates as [number, number])
        .setHTML(
          `<div style="font-size:11px;font-family:'Plus Jakarta Sans',Inter,sans-serif;color:#0f172a;">
            <strong>Mi ${Number(props.mile_marker).toFixed(1)}</strong> · ${escapeHtml(String(props.risk_level))}
            <div style="color:#475569;">${Number(props.wind_mph).toFixed(0)} mph wind · ${Number(props.rain_in_hr).toFixed(2)} in/h rain</div>
          </div>`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'checkpoints-circle', () => {
      map.getCanvas().style.cursor = '';
      hoverPopupRef.current?.remove();
    });

    map.on('mousemove', 'weather-heatmap-probe', (e) => {
      const props = e.features?.[0]?.properties;
      const geom = e.features?.[0]?.geometry as GeoJSON.Point | undefined;
      if (!props || !geom) return;

      hoverPopupRef.current?.remove();
      hoverPopupRef.current = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 8,
      })
        .setLngLat(geom.coordinates as [number, number])
        .setHTML(
          `<div style="font-size:11px;font-family:'Plus Jakarta Sans',Inter,sans-serif;color:#0f172a;">
            <strong>Corridor Weather (+${Number(props.hour_offset)}h)</strong>
            <div style="color:#475569;margin-top:2px;">
              Wind: <strong>${Number(props.wind_mph).toFixed(0)} mph</strong> ·
              Rain: <strong>${Number(props.rain_in).toFixed(2)} in/h</strong> ·
              Snow: <strong>${Number(props.snow_in).toFixed(2)} in/h</strong>
            </div>
          </div>`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'weather-heatmap-probe', () => {
      hoverPopupRef.current?.remove();
    });

    mapRef.current = map;
    return () => {
      popupRef.current?.remove();
      hoverPopupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ensureOverlayLayers, openCheckpointPopup]);

  // Only switch basemap when user toggles darkBasemap
  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedBasemapRef.current === darkBasemap) return;
    appliedBasemapRef.current = darkBasemap;
    map.setStyle(darkBasemap ? STYLE_DARK : STYLE_LIGHT);
  }, [darkBasemap]);

  const fitAllRoutes = useCallback(() => {
    const map = mapRef.current;
    if (!map || !analysis || analysis.routes.length === 0) return;

    const bounds = new maplibregl.LngLatBounds();
    for (const r of analysis.routes) {
      for (const [lng, lat] of r.geometry.coordinates) {
        bounds.extend([lng, lat]);
      }
    }
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, {
        padding: { top: 64, right: 64, bottom: 148, left: 64 },
        duration: 700,
      });
    }
  }, [analysis]);

  useEffect(() => {
    if (!analysis) return;
    fitAllRoutes();
  }, [analysis, fitAllRoutes]);

  // Sync routes, checkpoints, and endpoints
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (styleRevision === 0 && !map.getSource('routes-selected-segments')) {
      if (map.isStyleLoaded()) {
        ensureOverlayLayers(map);
      } else {
        return;
      }
    }

    const unselectedSrc = map.getSource('routes-unselected') as maplibregl.GeoJSONSource | undefined;
    const selectedSrc = map.getSource('routes-selected-segments') as maplibregl.GeoJSONSource | undefined;
    const cpSrc = map.getSource('checkpoints') as maplibregl.GeoJSONSource | undefined;
    const endpointsSrc = map.getSource('endpoints') as maplibregl.GeoJSONSource | undefined;

    if (!analysis || !selectedRoute) {
      unselectedSrc?.setData(EMPTY_FC);
      selectedSrc?.setData(EMPTY_FC);
      cpSrc?.setData(EMPTY_FC);
      endpointsSrc?.setData(EMPTY_FC);
      return;
    }

    const unselectedFeatures: GeoJSON.Feature[] = analysis.routes
      .filter((r) => r.route_id !== selectedRoute.route_id)
      .map((r) => ({
        type: 'Feature',
        properties: { route_id: r.route_id, rank: r.rank },
        geometry: r.geometry,
      }));

    unselectedSrc?.setData({ type: 'FeatureCollection', features: unselectedFeatures });
    selectedSrc?.setData(buildSelectedRiskSegments(selectedRoute));

    const cpFeatures: GeoJSON.Feature[] = selectedRoute.checkpoints.map((cp) => ({
      type: 'Feature',
      properties: {
        index: cp.index,
        mile_marker: cp.mile_marker,
        risk_score: cp.risk_score,
        risk_level: cp.risk_level,
        wind_mph: cp.weather.wind_mph,
        rain_in_hr: cp.weather.rain_in_hr,
      },
      geometry: { type: 'Point', coordinates: [cp.lng, cp.lat] },
    }));
    cpSrc?.setData({ type: 'FeatureCollection', features: cpFeatures });

    endpointsSrc?.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { kind: 'origin', label: analysis.origin.label },
          geometry: { type: 'Point', coordinates: [analysis.origin.lng, analysis.origin.lat] },
        },
        {
          type: 'Feature',
          properties: { kind: 'destination', label: analysis.destination.label },
          geometry: {
            type: 'Point',
            coordinates: [analysis.destination.lng, analysis.destination.lat],
          },
        },
      ],
    });
  }, [analysis, selectedRoute, styleRevision, ensureOverlayLayers]);

  // Sync 0-48h WebGL Heatmap & Truck position on slider scrub
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (styleRevision === 0 && !map.getSource('weather-heatmap')) {
      if (map.isStyleLoaded()) {
        ensureOverlayLayers(map);
      } else {
        return;
      }
    }

    if (map.getLayer('weather-heatmap-layer')) {
      map.setLayoutProperty('weather-heatmap-layer', 'visibility', showHeatmap ? 'visible' : 'none');
    }
    if (map.getLayer('weather-heatmap-probe')) {
      map.setLayoutProperty('weather-heatmap-probe', 'visibility', showHeatmap ? 'visible' : 'none');
    }

    const heatmapSrc = map.getSource('weather-heatmap') as maplibregl.GeoJSONSource | undefined;
    const truckSrc = map.getSource('truck-position') as maplibregl.GeoJSONSource | undefined;

    if (!analysis || !analysis.heatmap || analysis.heatmap.frames.length === 0) {
      heatmapSrc?.setData(EMPTY_FC);
      truckSrc?.setData(EMPTY_FC);
      return;
    }

    const frame = analysis.heatmap.frames[sliderHour] ?? analysis.heatmap.frames[0];
    const values = frame[heatmapMetric];

    const heatFeatures: GeoJSON.Feature[] = analysis.heatmap.points.map((pt, idx) => ({
      type: 'Feature',
      properties: {
        weight: normalizeHeatmapWeight(heatmapMetric, values[idx] ?? 0),
        hour_offset: frame.hour_offset,
        wind_mph: frame.wind_mph[idx] ?? 0,
        rain_in: frame.rain_in[idx] ?? 0,
        snow_in: frame.snow_in[idx] ?? 0,
      },
      geometry: { type: 'Point', coordinates: [pt.lng, pt.lat] },
    }));
    heatmapSrc?.setData({ type: 'FeatureCollection', features: heatFeatures });

    const truckCoord = interpolateTruckPosition(selectedRoute, sliderHour);
    truckSrc?.setData(
      truckCoord
        ? {
            type: 'FeatureCollection',
            features: [
              { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: truckCoord } },
            ],
          }
        : EMPTY_FC
    );
  }, [analysis, selectedRoute, sliderHour, showHeatmap, heatmapMetric, styleRevision, ensureOverlayLayers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedCheckpoint) return;
    map.easeTo({ center: [selectedCheckpoint.lng, selectedCheckpoint.lat], duration: 500 });
    openCheckpointPopup(selectedCheckpoint, map);
  }, [selectedCheckpoint, openCheckpointPopup]);

  return (
    <div className="relative h-full w-full bg-slate-100">
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-Left Map Utility Pills */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setDarkBasemap((v) => !v)}
          className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur-md transition hover:border-[#0B3A4A]/40 hover:text-[#0B3A4A]"
        >
          {darkBasemap ? (
            <Sun className="h-3.5 w-3.5 text-amber-500" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-[#0B3A4A]" />
          )}
          {darkBasemap ? 'Daylight Map' : 'Night Map'}
        </button>

        {analysis && (
          <button
            type="button"
            onClick={fitAllRoutes}
            className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur-md transition hover:border-[#0B3A4A]/40 hover:text-[#0B3A4A]"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[#0B3A4A]" />
            Fit Corridor
          </button>
        )}

        <div className="pointer-events-auto hidden items-center gap-2.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-slate-700 shadow-md backdrop-blur-md sm:flex">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Low
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Mod
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> High
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Severe
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-fuchsia-700" /> No Travel
          </span>
          {analysis && (
            <span className="tabular-nums flex items-center gap-1 border-l border-slate-200 pl-2 text-[#0B3A4A]">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-600 ring-2 ring-sky-200" /> Truck @+{sliderHour}h
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
