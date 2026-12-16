"""Pure-Python geospatial calculations, route checkpoint sampling, and corridor grid generation."""

from __future__ import annotations

import math
from typing import Any

EARTH_RADIUS_MILES = 3958.7613
METERS_TO_MILES = 0.000621371192237334


def haversine_miles(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in statute miles between two WGS84 points."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    a = min(1.0, max(0.0, a))
    return 2.0 * EARTH_RADIUS_MILES * math.asin(math.sqrt(a))


def bearing_degrees(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Initial great-circle bearing in degrees [0, 360) from point 1 to point 2."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_lambda = math.radians(lng2 - lng1)

    y = math.sin(d_lambda) * math.cos(phi2)
    x = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(d_lambda)
    return (math.degrees(math.atan2(y, x)) + 360.0) % 360.0


def destination_point(lat: float, lng: float, bearing_deg: float, distance_miles: float) -> tuple[float, float]:
    """Compute (lat, lng) reached by travelling distance_miles along initial bearing."""
    ang_dist = distance_miles / EARTH_RADIUS_MILES
    theta = math.radians(bearing_deg)
    phi1 = math.radians(lat)
    lam1 = math.radians(lng)

    sin_phi2 = math.sin(phi1) * math.cos(ang_dist) + math.cos(phi1) * math.sin(ang_dist) * math.cos(theta)
    sin_phi2 = min(1.0, max(-1.0, sin_phi2))
    phi2 = math.asin(sin_phi2)

    y = math.sin(theta) * math.sin(ang_dist) * math.cos(phi1)
    x = math.cos(ang_dist) - math.sin(phi1) * math.sin(phi2)
    lam2 = lam1 + math.atan2(y, x)
    lon2 = (math.degrees(lam2) + 540.0) % 360.0 - 180.0
    return (math.degrees(phi2), lon2)


def compute_cumulative_profile(
    coords: list[list[float]],
    ann_distances_m: list[float] | None = None,
    ann_durations_s: list[float] | None = None,
    total_distance_m: float | None = None,
    total_duration_s: float | None = None,
) -> dict[str, Any]:
    """
    Build cumulative miles and ETA seconds aligned with polyline coordinates [[lng, lat], ...].
    Uses OSRM per-segment annotations when aligned; falls back to Haversine proportional timing.
    """
    n = len(coords)
    if n == 0:
        return {"coords": [], "cum_miles": [0.0], "cum_seconds": [0.0], "total_miles": 0.0, "total_seconds": 0.0}
    if n == 1:
        return {"coords": coords, "cum_miles": [0.0], "cum_seconds": [0.0], "total_miles": 0.0, "total_seconds": 0.0}

    use_annotations = (
        ann_distances_m is not None
        and ann_durations_s is not None
        and len(ann_distances_m) == n - 1
        and len(ann_durations_s) == n - 1
        and sum(ann_distances_m) > 0
    )

    cum_miles = [0.0]
    cum_seconds = [0.0]

    if use_annotations:
        raw_miles = [d * METERS_TO_MILES for d in ann_distances_m]  # type: ignore[union-attr]
        raw_secs = list(ann_durations_s)  # type: ignore[arg-type]
        raw_total_mi = sum(raw_miles)
        raw_total_s = sum(raw_secs)
        dist_scale = ((total_distance_m * METERS_TO_MILES) / raw_total_mi) if (total_distance_m and raw_total_mi > 0) else 1.0
        dur_scale = (total_duration_s / raw_total_s) if (total_duration_s and raw_total_s > 0) else 1.0

        running_mi = 0.0
        running_s = 0.0
        for dm, ds in zip(raw_miles, raw_secs):
            running_mi += max(0.0, dm) * dist_scale
            running_s += max(0.0, ds) * dur_scale
            cum_miles.append(running_mi)
            cum_seconds.append(running_s)
    else:
        seg_miles: list[float] = []
        for i in range(n - 1):
            lng1, lat1 = coords[i][0], coords[i][1]
            lng2, lat2 = coords[i + 1][0], coords[i + 1][1]
            seg_miles.append(haversine_miles(lat1, lng1, lat2, lng2))

        raw_total_mi = sum(seg_miles)
        target_total_mi = (total_distance_m * METERS_TO_MILES) if total_distance_m else raw_total_mi
        target_total_s = float(total_duration_s) if total_duration_s is not None else (target_total_mi / 55.0) * 3600.0
        dist_scale = (target_total_mi / raw_total_mi) if raw_total_mi > 0 else 1.0

        running_mi = 0.0
        for dm in seg_miles:
            running_mi += dm * dist_scale
            cum_miles.append(running_mi)
            frac = (running_mi / target_total_mi) if target_total_mi > 0 else 0.0
            cum_seconds.append(frac * target_total_s)

    return {
        "coords": coords,
        "cum_miles": cum_miles,
        "cum_seconds": cum_seconds,
        "total_miles": cum_miles[-1],
        "total_seconds": cum_seconds[-1],
    }


def interpolate_at_mile(profile: dict[str, Any], target_mile: float) -> tuple[float, float, float]:
    """Return (lat, lng, eta_seconds) along the route profile at target_mile."""
    coords = profile["coords"]
    cum_miles = profile["cum_miles"]
    cum_seconds = profile["cum_seconds"]

    if not coords:
        return (0.0, 0.0, 0.0)
    if target_mile <= 0.0 or len(coords) == 1:
        return (coords[0][1], coords[0][0], cum_seconds[0])
    if target_mile >= cum_miles[-1]:
        return (coords[-1][1], coords[-1][0], cum_seconds[-1])

    # Binary search for segment [lo, lo+1]
    lo, hi = 0, len(cum_miles) - 1
    while lo + 1 < hi:
        mid = (lo + hi) // 2
        if cum_miles[mid] <= target_mile:
            lo = mid
        else:
            hi = mid

    m0, m1 = cum_miles[lo], cum_miles[lo + 1]
    span = m1 - m0
    frac = (target_mile - m0) / span if span > 1e-9 else 0.0
    frac = min(1.0, max(0.0, frac))

    lng = coords[lo][0] + frac * (coords[lo + 1][0] - coords[lo][0])
    lat = coords[lo][1] + frac * (coords[lo + 1][1] - coords[lo][1])
    eta_s = cum_seconds[lo] + frac * (cum_seconds[lo + 1] - cum_seconds[lo])
    return (lat, lng, eta_s)


def sample_route_checkpoints(profile: dict[str, Any], interval_miles: int) -> list[dict[str, Any]]:
    """
    Sample route every `interval_miles` (10 / 25 / 50), always including origin (mile 0)
    and destination (total_miles). Assigns midpoint-Voronoi segment_miles summing to total_miles.
    """
    total_miles = float(profile["total_miles"])
    if total_miles <= 0.05:
        lat, lng, eta_s = interpolate_at_mile(profile, 0.0)
        return [
            {
                "index": 0,
                "mile_marker": 0.0,
                "segment_miles": round(total_miles, 2),
                "lat": round(lat, 5),
                "lng": round(lng, 5),
                "eta_seconds": round(eta_s, 1),
            }
        ]

    sample_miles: list[float] = [0.0]
    current = float(interval_miles)
    while current < total_miles - 0.5:
        sample_miles.append(current)
        current += float(interval_miles)
    sample_miles.append(total_miles)

    checkpoints: list[dict[str, Any]] = []
    n = len(sample_miles)
    for idx, mile in enumerate(sample_miles):
        lat, lng, eta_s = interpolate_at_mile(profile, mile)
        if n == 1:
            seg_mi = total_miles
        elif idx == 0:
            seg_mi = (sample_miles[0] + sample_miles[1]) / 2.0 - sample_miles[0]
        elif idx == n - 1:
            seg_mi = sample_miles[-1] - (sample_miles[-2] + sample_miles[-1]) / 2.0
        else:
            seg_mi = (sample_miles[idx + 1] - sample_miles[idx - 1]) / 2.0

        checkpoints.append(
            {
                "index": idx,
                "mile_marker": round(mile, 1),
                "segment_miles": round(seg_mi, 2),
                "lat": round(lat, 5),
                "lng": round(lng, 5),
                "eta_seconds": round(eta_s, 1),
            }
        )

    return checkpoints


def downsample_coords(coords: list[list[float]], max_points: int = 550) -> list[list[float]]:
    """Uniformly decimate a polyline while keeping exact start & end coordinates."""
    n = len(coords)
    if n <= max_points or max_points < 3:
        return coords
    step = (n - 1) / (max_points - 1)
    indices = [round(i * step) for i in range(max_points - 1)] + [n - 1]
    seen: set[int] = set()
    result: list[list[float]] = []
    for idx in indices:
        if idx not in seen:
            seen.add(idx)
            result.append(coords[idx])
    return result


def route_separation_miles(coords_a: list[list[float]], coords_b: list[list[float]], sample_n: int = 24) -> float:
    """Estimate average spatial separation (miles) between two polylines."""
    if not coords_a or not coords_b:
        return float("inf")
    pts_a = downsample_coords(coords_a, sample_n)
    pts_b = downsample_coords(coords_b, sample_n)

    total_min_dist = 0.0
    for lng_a, lat_a in pts_a:
        best = min(haversine_miles(lat_a, lng_a, lat_b, lng_b) for lng_b, lat_b in pts_b)
        total_min_dist += best
    return total_min_dist / max(1, len(pts_a))


def build_corridor_grid(
    routes_profiles: list[dict[str, Any]],
    flank_miles: float = 28.0,
    max_points: int = 45,
) -> list[dict[str, float]]:
    """
    Create a deduplicated 2D weather corridor grid covering all route options plus
    left/right lateral flanks so the 0-48h heatmap renders a true geographic corridor.
    """
    if not routes_profiles:
        return []

    raw_candidates: list[tuple[float, float]] = []
    for profile in routes_profiles:
        total_mi = float(profile["total_miles"])
        # Sample ~15 spine stations per route
        num_spine = min(18, max(5, int(total_mi / 45.0) + 4))
        for i in range(num_spine):
            frac = i / max(1, num_spine - 1)
            m = frac * total_mi
            lat, lng, _ = interpolate_at_mile(profile, m)
            raw_candidates.append((lat, lng))

            # Add left/right flank points using local route heading
            ahead_m = min(total_mi, m + max(5.0, total_mi * 0.03))
            behind_m = max(0.0, m - max(5.0, total_mi * 0.03))
            lat_a, lng_a, _ = interpolate_at_mile(profile, behind_m)
            lat_b, lng_b, _ = interpolate_at_mile(profile, ahead_m)
            if haversine_miles(lat_a, lng_a, lat_b, lng_b) > 0.5:
                hdg = bearing_degrees(lat_a, lng_a, lat_b, lng_b)
                raw_candidates.append(destination_point(lat, lng, (hdg + 90.0) % 360.0, flank_miles))
                raw_candidates.append(destination_point(lat, lng, (hdg - 90.0) % 360.0, flank_miles))

    # Deduplicate points closer than dynamic cell spacing so we stay <= max_points
    cell_deg = 0.28
    for _ in range(6):
        deduped: dict[tuple[int, int], tuple[float, float]] = {}
        for lat, lng in raw_candidates:
            key = (round(lat / cell_deg), round(lng / cell_deg))
            if key not in deduped:
                deduped[key] = (round(lat, 4), round(lng, 4))
        if len(deduped) <= max_points:
            return [{"lat": lat, "lng": lng} for lat, lng in deduped.values()]
        cell_deg *= 1.32

    points = list(deduped.values())[:max_points]
    return [{"lat": lat, "lng": lng} for lat, lng in points]
