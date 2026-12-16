export type RiskLevel = 'Low' | 'Moderate' | 'High' | 'Severe' | 'No Travel';

export type SampleIntervalMiles = 10 | 25 | 50;

export type HeatmapMetric = 'risk' | 'wind_mph' | 'rain_in' | 'snow_in';

export interface GeocodePlace {
  id: string;
  label: string;
  name: string;
  city: string;
  state: string;
  country: string;
  lat: number;
  lng: number;
}

export interface EndpointCoords {
  lat: number;
  lng: number;
  label?: string;
}

export interface CheckpointWeather {
  wind_mph: number;
  wind_gusts_mph: number;
  rain_in_hr: number;
  snow_in_hr: number;
  temp_f: number;
  weather_code: number;
}

export interface Checkpoint {
  index: number;
  mile_marker: number;
  segment_miles: number;
  lat: number;
  lng: number;
  eta_seconds: number;
  eta_iso: string;
  weather: CheckpointWeather;
  risk_score: number;
  risk_level: RiskLevel;
  wind_risk_score: number;
  rain_risk_score: number;
  snow_risk_score: number;
  load_rule_applied: boolean;
  load_rule_note: string | null;
  reasons: string[];
}

export interface RouteSummary {
  no_travel_miles: number;
  severe_miles: number;
  high_miles: number;
  moderate_miles: number;
  low_miles: number;
  average_risk: number;
  max_risk_score: number;
  max_risk_level: RiskLevel;
  max_wind_mph: number;
  max_rain_in_hr: number;
  max_snow_in_hr: number;
  duration_seconds: number;
  distance_miles: number;
}

export interface RouteOption {
  route_id: string;
  corridor_label: string;
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
  eta_iso: string;
  summary: RouteSummary;
  checkpoints: Checkpoint[];
  rank: number;
  recommended: boolean;
  recommendation_reason: string;
}

export interface HeatmapFrame {
  hour_offset: number;
  timestamp: string;
  risk: number[];
  wind_mph: number[];
  rain_in: number[];
  snow_in: number[];
}

export interface CorridorHeatmap {
  points: { lat: number; lng: number }[];
  frames: HeatmapFrame[];
}

export interface AnalyzeRoutesRequest {
  origin: string;
  destination: string;
  origin_coords?: EndpointCoords | null;
  destination_coords?: EndpointCoords | null;
  departure_time: string;
  load_weight_lb: number;
  sample_interval_miles: SampleIntervalMiles;
}

export interface AnalyzeRoutesResponse {
  origin: EndpointCoords & { label: string };
  destination: EndpointCoords & { label: string };
  departure_time: string;
  load_weight_lb: number;
  sample_interval_miles: SampleIntervalMiles;
  routes: RouteOption[];
  heatmap: CorridorHeatmap;
}
