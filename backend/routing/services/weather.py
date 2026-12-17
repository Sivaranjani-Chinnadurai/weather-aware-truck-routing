"""Weather forecasting with Open-Meteo primary, automatic MET Norway fallback, and caching."""

from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from typing import Any

import requests
from django.conf import settings
from django.core.cache import cache

from .risk import evaluate_checkpoint_risk

HOURLY_VARS = "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall,temperature_2m"
BATCH_SIZE = 75
WEATHER_CACHE_TTL_SECONDS = 3600
DEFAULT_FORECAST_DAYS = 4
MET_NO_USER_AGENT = "SpotterRouteShield/1.0 github.com/Sivaranjani-Chinnadurai/weather-aware-truck-routing"
MS_TO_MPH = 2.2369362920544
MM_TO_INCH = 0.03937007874015748


class WeatherError(Exception):
    pass


def _cell_key(lat: float, lng: float) -> tuple[float, float]:
    """Quantize coordinate to ~0.50 deg (~35 mi) grid cell for fast, rate-limit-safe batching."""
    return (round(lat / 0.50) * 0.50, round(lng / 0.50) * 0.50)


def _fetch_open_meteo_chunk(
    coords_chunk: list[tuple[float, float]],
    forecast_days: int = DEFAULT_FORECAST_DAYS,
) -> list[dict[str, Any]]:
    lats = ",".join(f"{lat:.4f}" for lat, _ in coords_chunk)
    lngs = ",".join(f"{lng:.4f}" for _, lng in coords_chunk)
    url = f"{settings.OPEN_METEO_BASE_URL}/v1/forecast"
    params = {
        "latitude": lats,
        "longitude": lngs,
        "hourly": HOURLY_VARS,
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "temperature_unit": "fahrenheit",
        "timezone": "UTC",
        "forecast_days": forecast_days,
    }

    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            resp = requests.get(url, params=params, timeout=settings.HTTP_TIMEOUT_SECONDS)
            if resp.status_code == 429:
                raise WeatherError("Open-Meteo rate-limited")
            if resp.status_code in (500, 502, 503, 504) and attempt == 0:
                time.sleep(0.4)
                continue
            if not resp.ok:
                raise WeatherError(f"Weather API returned HTTP {resp.status_code}")

            payload = resp.json()
            if isinstance(payload, list):
                return payload
            if isinstance(payload, dict) and "hourly" in payload:
                return [payload]
            if isinstance(payload, dict) and payload.get("error"):
                raise WeatherError(payload.get("reason") or "Weather API error")
            raise WeatherError("Unexpected response format from Open-Meteo")
        except requests.RequestException as exc:
            last_exc = exc
            if attempt == 0:
                time.sleep(0.4)
                continue
    raise WeatherError(f"Weather API request failed: {last_exc}")


def _parse_open_meteo_item(item: dict[str, Any]) -> dict[str, Any]:
    hourly = item.get("hourly") or {}
    times_iso = hourly.get("time") or []
    epochs = [
        datetime.fromisoformat(ts).replace(tzinfo=timezone.utc).timestamp()
        for ts in times_iso
    ]
    return {
        "epochs": epochs,
        "times": times_iso,
        "wind_speed_10m": [float(v or 0.0) for v in hourly.get("wind_speed_10m", [])],
        "wind_gusts_10m": [float(v or 0.0) for v in hourly.get("wind_gusts_10m", [])],
        "rain": [float(v or 0.0) for v in hourly.get("rain", [])],
        "showers": [float(v or 0.0) for v in hourly.get("showers", [])],
        "snowfall": [float(v or 0.0) for v in hourly.get("snowfall", [])],
        "temperature_2m": [float(v if v is not None else 50.0) for v in hourly.get("temperature_2m", [])],
        "weather_code": [0] * len(epochs),
    }


def _fetch_met_no_point(lat: float, lng: float) -> dict[str, Any]:
    """Fallback weather fetch via MET Norway Locationforecast 2.0 (free, global, no API key)."""
    url = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
    headers = {"User-Agent": MET_NO_USER_AGENT}
    resp = requests.get(
        url,
        params={"lat": round(lat, 4), "lon": round(lng, 4)},
        headers=headers,
        timeout=settings.HTTP_TIMEOUT_SECONDS,
    )
    if not resp.ok:
        raise WeatherError(f"Fallback weather API returned HTTP {resp.status_code}")

    payload = resp.json()
    timeseries = (payload.get("properties") or {}).get("timeseries") or []
    if not timeseries:
        raise WeatherError("Fallback weather API returned empty timeseries.")

    epochs: list[float] = []
    times: list[str] = []
    winds: list[float] = []
    gusts: list[float] = []
    rains: list[float] = []
    showers: list[float] = []
    snows: list[float] = []
    temps_f: list[float] = []

    for entry in timeseries:
        ts_str = entry.get("time") or ""
        if not ts_str:
            continue
        dt = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
        epochs.append(dt.timestamp())
        times.append(ts_str)

        data = entry.get("data") or {}
        instant = (data.get("instant") or {}).get("details") or {}
        wind_ms = float(instant.get("wind_speed") or 0.0)
        wind_mph = wind_ms * MS_TO_MPH
        gust_ms = instant.get("wind_speed_of_gust")
        gust_mph = float(gust_ms) * MS_TO_MPH if gust_ms is not None else wind_mph * 1.25
        temp_c = float(instant.get("air_temperature") if instant.get("air_temperature") is not None else 10.0)
        temp_f = temp_c * 9.0 / 5.0 + 32.0

        next1 = data.get("next_1_hours") or {}
        next6 = data.get("next_6_hours") or {}
        if next1:
            precip_mm = float((next1.get("details") or {}).get("precipitation_amount") or 0.0)
            symbol = ((next1.get("summary") or {}).get("symbol_code") or "").lower()
        else:
            precip_mm = float((next6.get("details") or {}).get("precipitation_amount") or 0.0) / 6.0
            symbol = ((next6.get("summary") or {}).get("symbol_code") or "").lower()

        precip_in_hr = precip_mm * MM_TO_INCH
        if "snow" in symbol or (precip_in_hr > 0 and temp_c <= 0.5):
            rain_in = 0.0
            snow_in = precip_in_hr * 10.0  # Standard 10:1 snow-to-liquid ratio
        elif "sleet" in symbol:
            rain_in = precip_in_hr * 0.5
            snow_in = precip_in_hr * 5.0
        else:
            rain_in = precip_in_hr
            snow_in = 0.0

        winds.append(wind_mph)
        gusts.append(gust_mph)
        rains.append(rain_in)
        showers.append(0.0)
        snows.append(snow_in)
        temps_f.append(temp_f)

    return {
        "epochs": epochs,
        "times": times,
        "wind_speed_10m": winds,
        "wind_gusts_10m": gusts,
        "rain": rains,
        "showers": showers,
        "snowfall": snows,
        "temperature_2m": temps_f,
        "weather_code": [0] * len(epochs),
    }


def fetch_weather_for_points(
    points: list[tuple[float, float]],
    forecast_days: int = DEFAULT_FORECAST_DAYS,
) -> dict[tuple[float, float], dict[str, Any]]:
    """
    Fetch hourly forecasts for (lat, lng) points using spatial deduplication, caching,
    Open-Meteo batched requests, and automatic MET Norway fallback on rate limits.
    """
    unique_cells = list({_cell_key(lat, lng) for lat, lng in points})
    result: dict[tuple[float, float], dict[str, Any]] = {}
    missing_cells: list[tuple[float, float]] = []

    for cell in unique_cells:
        ck = f"wx2:{cell[0]:.2f},{cell[1]:.2f}:{forecast_days}"
        cached = cache.get(ck)
        if cached is not None:
            result[cell] = cached
        else:
            missing_cells.append(cell)

    if not missing_cells:
        return result

    fallback_cells: list[tuple[float, float]] = []
    chunks = [missing_cells[i : i + BATCH_SIZE] for i in range(0, len(missing_cells), BATCH_SIZE)]

    for idx, chunk in enumerate(chunks):
        if idx > 0:
            time.sleep(0.2)
        try:
            responses = _fetch_open_meteo_chunk(chunk, forecast_days)
            for cell, item in zip(chunk, responses):
                parsed = _parse_open_meteo_item(item)
                ck = f"wx2:{cell[0]:.2f},{cell[1]:.2f}:{forecast_days}"
                cache.set(ck, parsed, timeout=WEATHER_CACHE_TTL_SECONDS)
                result[cell] = parsed
        except WeatherError:
            fallback_cells.extend(chunk)

    if fallback_cells:
        with ThreadPoolExecutor(max_workers=6) as pool:
            future_to_cell = {
                pool.submit(_fetch_met_no_point, cell[0], cell[1]): cell
                for cell in fallback_cells
            }
            for future in as_completed(future_to_cell):
                cell = future_to_cell[future]
                try:
                    parsed = future.result()
                except requests.RequestException as exc:
                    raise WeatherError(f"Weather service unavailable: {exc}") from exc
                ck = f"wx2:{cell[0]:.2f},{cell[1]:.2f}:{forecast_days}"
                cache.set(ck, parsed, timeout=WEATHER_CACHE_TTL_SECONDS)
                result[cell] = parsed

    return result


def interpolate_weather_at_time(hourly: dict[str, Any], target_dt_utc: datetime) -> dict[str, Any]:
    """Linearly interpolate hourly forecast variables at an exact UTC arrival timestamp."""
    epochs: list[float] = hourly["epochs"]
    if not epochs:
        raise WeatherError("Forecast data contains no hourly timestamps.")

    target_ts = target_dt_utc.astimezone(timezone.utc).timestamp()
    if target_ts < epochs[0] - 3600 or target_ts > epochs[-1] + 3600:
        raise WeatherError(
            "Selected departure/arrival window is outside the available forecast range. "
            "Please pick a departure time within the next 2–3 days."
        )

    if target_ts <= epochs[0]:
        idx0, idx1, alpha = 0, 0, 0.0
    elif target_ts >= epochs[-1]:
        last = len(epochs) - 1
        idx0, idx1, alpha = last, last, 0.0
    else:
        lo, hi = 0, len(epochs) - 1
        while lo + 1 < hi:
            mid = (lo + hi) // 2
            if epochs[mid] <= target_ts:
                lo = mid
            else:
                hi = mid
        idx0, idx1 = lo, lo + 1
        span = epochs[idx1] - epochs[idx0]
        alpha = (target_ts - epochs[idx0]) / span if span > 0 else 0.0

    def _lerp(arr: list[float]) -> float:
        if not arr:
            return 0.0
        v0 = arr[min(idx0, len(arr) - 1)]
        v1 = arr[min(idx1, len(arr) - 1)]
        return v0 + alpha * (v1 - v0)

    wind_mph = _lerp(hourly["wind_speed_10m"])
    gusts_mph = _lerp(hourly["wind_gusts_10m"])
    rain_in_hr = _lerp(hourly["rain"]) + _lerp(hourly["showers"])
    snow_in_hr = _lerp(hourly["snowfall"])
    temp_f = _lerp(hourly["temperature_2m"])
    nearest_idx = idx1 if alpha >= 0.5 else idx0
    wmo_code = hourly["weather_code"][min(nearest_idx, len(hourly["weather_code"]) - 1)] if hourly["weather_code"] else 0

    return {
        "wind_mph": round(wind_mph, 1),
        "wind_gusts_mph": round(gusts_mph, 1),
        "rain_in_hr": round(rain_in_hr, 2),
        "snow_in_hr": round(snow_in_hr, 2),
        "temp_f": round(temp_f, 1),
        "weather_code": wmo_code,
    }


def lookup_weather_for_point(
    weather_map: dict[tuple[float, float], dict[str, Any]],
    lat: float,
    lng: float,
    target_dt_utc: datetime,
) -> dict[str, Any]:
    cell = _cell_key(lat, lng)
    hourly = weather_map.get(cell)
    if hourly is None:
        raise WeatherError("Missing forecast data for route corridor cell.")
    return interpolate_weather_at_time(hourly, target_dt_utc)


def build_corridor_heatmap(
    grid_points: list[dict[str, float]],
    weather_map: dict[tuple[float, float], dict[str, Any]],
    departure_dt_utc: datetime,
    load_weight_lb: float,
) -> dict[str, Any]:
    """
    Build 49 hourly frames (t = 0..48h from departure) across the trip corridor grid
    for the interactive 0-48 hour heatmap slider.
    """
    frames: list[dict[str, Any]] = []
    for hour_offset in range(49):
        frame_dt = departure_dt_utc + timedelta(hours=hour_offset)
        risk_vals: list[float] = []
        wind_vals: list[float] = []
        rain_vals: list[float] = []
        snow_vals: list[float] = []

        for pt in grid_points:
            wx = lookup_weather_for_point(weather_map, pt["lat"], pt["lng"], frame_dt)
            risk = evaluate_checkpoint_risk(
                wind_mph=wx["wind_mph"],
                rain_in_hr=wx["rain_in_hr"],
                snow_in_hr=wx["snow_in_hr"],
                load_weight_lb=load_weight_lb,
            )
            continuous_hazard = max(
                risk.risk_score / 4.0,
                min(1.0, wx["wind_mph"] / 60.0) * 0.55,
                min(1.0, wx["rain_in_hr"] / 1.0) * 0.65,
                min(1.0, wx["snow_in_hr"] / 3.0) * 0.70,
            )
            risk_vals.append(round(max(0.08, min(1.0, continuous_hazard)), 3))
            wind_vals.append(wx["wind_mph"])
            rain_vals.append(wx["rain_in_hr"])
            snow_vals.append(wx["snow_in_hr"])

        frames.append(
            {
                "hour_offset": hour_offset,
                "timestamp": frame_dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
                "risk": risk_vals,
                "wind_mph": wind_vals,
                "rain_in": rain_vals,
                "snow_in": snow_vals,
            }
        )

    return {
        "points": grid_points,
        "frames": frames,
    }
