"""Routing service using OSRM to generate 3 distinct road-network route options."""

from __future__ import annotations

import hashlib
import time
from collections import defaultdict
from typing import Any

import requests
from django.conf import settings
from django.core.cache import cache

from .geometry import (
    bearing_degrees,
    compute_cumulative_profile,
    destination_point,
    haversine_miles,
    route_separation_miles,
)


class RoutingError(Exception):
    pass


def _extract_route_summary(osrm_route: dict[str, Any], fallback_idx: int) -> str:
    """Build a concise highway/corridor label like 'via I-80 W & I-76 W' from OSRM steps."""
    dist_by_road: dict[str, float] = defaultdict(float)
    for leg in osrm_route.get("legs", []):
        for step in leg.get("steps", []):
            ref = (step.get("ref") or "").strip()
            name = (step.get("name") or "").strip()
            label = ref.split(";")[0].strip() if ref else name
            if label:
                dist_by_road[label] += float(step.get("distance") or 0.0)

    if not dist_by_road:
        return f"Corridor Option {fallback_idx}"

    top_roads = [road for road, _ in sorted(dist_by_road.items(), key=lambda kv: kv[1], reverse=True)[:2]]
    return "via " + " & ".join(top_roads)


def _extract_annotations(osrm_route: dict[str, Any], coords_len: int) -> tuple[list[float] | None, list[float] | None]:
    ann_distances: list[float] = []
    ann_durations: list[float] = []
    for leg in osrm_route.get("legs", []):
        ann = leg.get("annotation") or {}
        d_list = ann.get("distance")
        t_list = ann.get("duration")
        if isinstance(d_list, list) and isinstance(t_list, list):
            ann_distances.extend(float(x) for x in d_list)
            ann_durations.extend(float(x) for x in t_list)

    if len(ann_distances) == coords_len - 1 and len(ann_durations) == coords_len - 1:
        return ann_distances, ann_durations
    return None, None


def _call_osrm(waypoints: list[tuple[float, float]], alternatives: int | bool = False) -> list[dict[str, Any]]:
    """Execute an OSRM route query for waypoints [(lat, lng), ...]."""
    coord_str = ";".join(f"{lng:.6f},{lat:.6f}" for lat, lng in waypoints)
    url = f"{settings.OSRM_BASE_URL}/route/v1/driving/{coord_str}"
    params = {
        "alternatives": 3 if alternatives is True else (alternatives if isinstance(alternatives, int) else "false"),
        "geometries": "geojson",
        "overview": "full",
        "steps": "true",
        "annotations": "distance,duration",
    }

    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            resp = requests.get(url, params=params, timeout=settings.HTTP_TIMEOUT_SECONDS)
            if resp.status_code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(0.6 * (attempt + 1))
                continue
            if not resp.ok:
                raise RoutingError(f"Routing API returned HTTP {resp.status_code}")

            payload = resp.json()
            if payload.get("code") != "Ok":
                raise RoutingError(payload.get("message") or f"Routing API error: {payload.get('code')}")

            return payload.get("routes") or []
        except requests.RequestException as exc:
            last_exc = exc
            if attempt < 2:
                time.sleep(0.5 * (attempt + 1))
                continue
    raise RoutingError(f"Routing API request failed: {last_exc}")


def _is_distinct_route(candidate_coords: list[list[float]], existing: list[dict[str, Any]], min_sep_miles: float) -> bool:
    for item in existing:
        sep = route_separation_miles(candidate_coords, item["coords"])
        if sep < min_sep_miles:
            return False
    return True


def fetch_three_routes(
    origin_lat: float,
    origin_lng: float,
    dest_lat: float,
    dest_lng: float,
) -> list[dict[str, Any]]:
    """
    Generate up to 3 distinct road routes between origin and destination using OSRM.
    If OSRM's built-in `alternatives=3` returns fewer than 3 distinct corridors,
    queries lateral-offset via-waypoints to find genuine alternate highways.
    """
    cache_key = "osrm:" + hashlib.md5(
        f"{origin_lat:.4f},{origin_lng:.4f}->{dest_lat:.4f},{dest_lng:.4f}".encode()
    ).hexdigest()
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    raw_routes = _call_osrm([(origin_lat, origin_lng), (dest_lat, dest_lng)], alternatives=3)
    if not raw_routes:
        raise RoutingError("No drivable route found between origin and destination.")

    direct_miles = haversine_miles(origin_lat, origin_lng, dest_lat, dest_lng)
    # Require meaningful corridor separation proportional to trip length (at least 0.3 mi, up to 2.5 mi)
    min_sep_miles = min(2.5, max(0.3, direct_miles * 0.012))

    collected: list[dict[str, Any]] = []

    def _try_add(raw_route: dict[str, Any], force: bool = False) -> None:
        geom = raw_route.get("geometry") or {}
        coords = geom.get("coordinates") or []
        if len(coords) < 2:
            return
        if not force and not _is_distinct_route(coords, collected, min_sep_miles):
            return

        idx = len(collected) + 1
        ann_dist, ann_dur = _extract_annotations(raw_route, len(coords))
        distance_m = float(raw_route.get("distance") or 0.0)
        duration_s = float(raw_route.get("duration") or 0.0)
        profile = compute_cumulative_profile(
            coords=coords,
            ann_distances_m=ann_dist,
            ann_durations_s=ann_dur,
            total_distance_m=distance_m,
            total_duration_s=duration_s,
        )
        collected.append(
            {
                "route_id": f"route-{idx}",
                "corridor_label": _extract_route_summary(raw_route, idx),
                "coords": coords,
                "profile": profile,
                "distance_m": distance_m,
                "duration_s": duration_s,
            }
        )

    for r in raw_routes:
        _try_add(r, force=(len(collected) == 0))
        if len(collected) >= 3:
            break

    # If fewer than 3 distinct routes returned by OSRM alternatives, probe lateral via-waypoints
    if len(collected) < 3 and direct_miles >= 3.0:
        hdg = bearing_degrees(origin_lat, origin_lng, dest_lat, dest_lng)
        lat_1_3 = origin_lat + (dest_lat - origin_lat) * 0.35
        lng_1_3 = origin_lng + (dest_lng - origin_lng) * 0.35
        mid_lat = (origin_lat + dest_lat) / 2.0
        mid_lng = (origin_lng + dest_lng) / 2.0
        lat_2_3 = origin_lat + (dest_lat - origin_lat) * 0.65
        lng_2_3 = origin_lng + (dest_lng - origin_lng) * 0.65

        probes = [
            (mid_lat, mid_lng, 90.0, 0.12),
            (mid_lat, mid_lng, -90.0, 0.12),
            (mid_lat, mid_lng, 90.0, 0.22),
            (mid_lat, mid_lng, -90.0, 0.22),
            (lat_1_3, lng_1_3, 90.0, 0.16),
            (lat_2_3, lng_2_3, 90.0, 0.16),
            (lat_1_3, lng_1_3, -90.0, 0.16),
            (mid_lat, mid_lng, 90.0, 0.32),
        ]
        fallback_candidates: list[dict[str, Any]] = list(raw_routes)
        for probe_idx, (anchor_lat, anchor_lng, angle_delta, ratio) in enumerate(probes):
            if len(collected) >= 3:
                break
            if probe_idx > 0:
                time.sleep(0.15)
            offset_mi = min(140.0, max(3.5, direct_miles * ratio))
            via_lat, via_lng = destination_point(anchor_lat, anchor_lng, (hdg + angle_delta) % 360.0, offset_mi)
            try:
                alt_routes = _call_osrm(
                    [(origin_lat, origin_lng), (via_lat, via_lng), (dest_lat, dest_lng)],
                    alternatives=False,
                )
            except RoutingError:
                continue

            for r in alt_routes:
                # Reject wild detours > 1.85x primary route distance
                primary_dist = collected[0]["distance_m"]
                if primary_dist > 0 and float(r.get("distance") or 0.0) > primary_dist * 1.85:
                    continue
                fallback_candidates.append(r)
                _try_add(r, force=False)
                if len(collected) >= 3:
                    break

        # Second pass with relaxed separation if still < 3 routes so minimum 3 options are shown
        if len(collected) < 3:
            relaxed_sep = max(0.05, min_sep_miles * 0.2)
            for r in fallback_candidates:
                if len(collected) >= 3:
                    break
                geom = r.get("geometry") or {}
                coords = geom.get("coordinates") or []
                if len(coords) >= 2 and _is_distinct_route(coords, collected, relaxed_sep):
                    _try_add(r, force=True)

    cache.set(cache_key, collected[:3], timeout=1800)
    return collected[:3]
