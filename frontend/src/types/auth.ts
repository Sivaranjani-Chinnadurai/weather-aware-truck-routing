import type { SampleIntervalMiles } from './routing';

export interface DriverUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  company_name: string;
  cdl_number: string;
  home_base: string;
  default_load_weight_lb: number;
  preferred_sample_interval: SampleIntervalMiles;
  date_joined: string;
}

export interface SavedTrip {
  id: number;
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
  created_at: string;
}

export interface AuthResponse {
  token: string;
  user: DriverUser;
}

export interface ProfileResponse {
  user: DriverUser;
  saved_trips: SavedTrip[];
}
