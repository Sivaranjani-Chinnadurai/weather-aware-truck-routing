"""REST API views for geocoding and weather-aware truck route analysis."""

from __future__ import annotations

import hashlib
from datetime import timedelta, timezone
from typing import Any

from django.core.cache import cache
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .serializers import RouteAnalyzeRequestSerializer
from .services.geocoding import GeocodingError, resolve_location, search_places
from .services.geometry import build_corridor_grid, downsample_coords, sample_route_checkpoints
from .services.osrm import RoutingError, fetch_three_routes
from .services.risk import evaluate_checkpoint_risk, rank_routes, summarize_route_risk
from .services.weather import (
    WeatherError,
    build_corridor_heatmap,
    fetch_weather_for_points,
    lookup_weather_for_point,
)


@api_view(["GET"])
def health_check(request):
    return Response({"status": "ok"})


@api_view(["GET"])
def geocode_search(request):
    query = (request.query_params.get("q") or "").strip()
    try:
        limit = min(10, max(1, int(request.query_params.get("limit", 6))))
    except ValueError:
        limit = 6

    if len(query) < 2:
        return Response({"results": []})

    try:
        results = search_places(query, limit=limit)
    except GeocodingError as exc:
        return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

    return Response({"results": results})


def _resolve_endpoint(
    coords_input: dict[str, Any] | None,
    text_input: str | None,
) -> dict[str, Any]:
    if coords_input:
        label = (coords_input.get("label") or text_input or "").strip()
        if not label:
            label = f"{coords_input['lat']:.4f}, {coords_input['lng']:.4f}"
        return {
            "lat": float(coords_input["lat"]),
            "lng": float(coords_input["lng"]),
            "label": label,
        }
    return resolve_location(text_input or "")


@api_view(["POST"])
def analyze_routes(request):
    serializer = RouteAnalyzeRequestSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {"detail": "Invalid request parameters.", "errors": serializer.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )

    data = serializer.validated_data
    departure_dt = data["departure_time"].astimezone(timezone.utc)
    load_weight_lb = float(data["load_weight_lb"])
    interval_miles = int(data["sample_interval_miles"])

    try:
        origin = _resolve_endpoint(data.get("origin_coords"), data.get("origin"))
        destination = _resolve_endpoint(data.get("destination_coords"), data.get("destination"))
    except GeocodingError as exc:
        return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

    analyze_key = "analyze:" + hashlib.md5(
        f"{origin['lat']:.4f},{origin['lng']:.4f}->{destination['lat']:.4f},{destination['lng']:.4f}:"
        f"{departure_dt.strftime('%Y-%m-%dT%H:%M')}:{load_weight_lb:.1f}:{interval_miles}".encode()
    ).hexdigest()
    cached_payload = cache.get(analyze_key)
    if cached_payload is not None:
        return Response(cached_payload)

    try:
        raw_routes = fetch_three_routes(
            origin["lat"],
            origin["lng"],
            destination["lat"],
            destination["lng"],
        )
    except RoutingError as exc:
        return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

    # Sample checkpoints along each route & build 2D corridor grid for 0-48h heatmap
    sampled_by_route: list[list[dict[str, Any]]] = []
    all_weather_points: list[tuple[float, float]] = []

    for route in raw_routes:
        cps = sample_route_checkpoints(route["profile"], interval_miles=interval_miles)
        sampled_by_route.append(cps)
        for cp in cps:
            all_weather_points.append((cp["lat"], cp["lng"]))

    grid_points = build_corridor_grid([r["profile"] for r in raw_routes])
    for pt in grid_points:
        all_weather_points.append((pt["lat"], pt["lng"]))

    try:
        weather_map = fetch_weather_for_points(all_weather_points)
    except WeatherError as exc:
        return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

    analyzed_routes: list[dict[str, Any]] = []
    try:
        for route, raw_cps in zip(raw_routes, sampled_by_route):
            evaluated_cps: list[dict[str, Any]] = []
            for cp in raw_cps:
                arrival_dt = departure_dt + timedelta(seconds=float(cp["eta_seconds"]))
                wx = lookup_weather_for_point(weather_map, cp["lat"], cp["lng"], arrival_dt)
                risk = evaluate_checkpoint_risk(
                    wind_mph=wx["wind_mph"],
                    rain_in_hr=wx["rain_in_hr"],
                    snow_in_hr=wx["snow_in_hr"],
                    load_weight_lb=load_weight_lb,
                )
                evaluated_cps.append(
                    {
                        "index": cp["index"],
                        "mile_marker": cp["mile_marker"],
                        "segment_miles": cp["segment_miles"],
                        "lat": cp["lat"],
                        "lng": cp["lng"],
                        "eta_seconds": cp["eta_seconds"],
                        "eta_iso": arrival_dt.isoformat().replace("+00:00", "Z"),
                        "weather": wx,
                        "risk_score": risk.risk_score,
                        "risk_level": risk.risk_level,
                        "wind_risk_score": risk.wind_risk_score,
                        "rain_risk_score": risk.rain_risk_score,
                        "snow_risk_score": risk.snow_risk_score,
                        "load_rule_applied": risk.load_rule_applied,
                        "load_rule_note": risk.load_rule_note,
                        "reasons": risk.reasons,
                    }
                )

            total_miles = float(route["profile"]["total_miles"])
            duration_s = float(route["profile"]["total_seconds"])
            summary = summarize_route_risk(evaluated_cps, total_miles, duration_s)
            arrival_final = departure_dt + timedelta(seconds=duration_s)

            analyzed_routes.append(
                {
                    "route_id": route["route_id"],
                    "corridor_label": route["corridor_label"],
                    "geometry": {
                        "type": "LineString",
                        "coordinates": downsample_coords(route["coords"], max_points=600),
                    },
                    "eta_iso": arrival_final.isoformat().replace("+00:00", "Z"),
                    "summary": summary,
                    "checkpoints": evaluated_cps,
                }
            )

        ranked_routes = rank_routes(analyzed_routes)
        heatmap = build_corridor_heatmap(
            grid_points=grid_points,
            weather_map=weather_map,
            departure_dt_utc=departure_dt,
            load_weight_lb=load_weight_lb,
        )
    except WeatherError as exc:
        return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

    response_payload = {
        "origin": origin,
        "destination": destination,
        "departure_time": departure_dt.isoformat().replace("+00:00", "Z"),
        "load_weight_lb": load_weight_lb,
        "sample_interval_miles": interval_miles,
        "routes": ranked_routes,
        "heatmap": heatmap,
    }
    cache.set(analyze_key, response_payload, timeout=300)
    return Response(response_payload)
