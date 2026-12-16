"""Geocoding service using Photon (autocomplete-friendly OSM search) with Nominatim fallback."""

from __future__ import annotations

import hashlib
import re
from typing import Any

import requests
from django.conf import settings
from django.core.cache import cache

COORD_RE = re.compile(r"^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$")
USER_AGENT = "SpotterWeatherTruckRouting/1.0 (internship-assessment)"


class GeocodingError(Exception):
    pass


def _format_photon_feature(feature: dict[str, Any]) -> dict[str, Any] | None:
    geom = feature.get("geometry") or {}
    coords = geom.get("coordinates") or []
    if len(coords) < 2:
        return None
    lng, lat = float(coords[0]), float(coords[1])
    props = feature.get("properties") or {}

    name = props.get("name") or props.get("street") or ""
    city = props.get("city") or props.get("town") or props.get("village") or props.get("county") or ""
    state = props.get("state") or ""
    country = props.get("country") or ""

    parts: list[str] = []
    for part in [name, city, state, country]:
        if part and part not in parts:
            parts.append(part)
    label = ", ".join(parts) if parts else f"{lat:.4f}, {lng:.4f}"

    return {
        "id": f"photon:{props.get('osm_id', f'{lat:.4f},{lng:.4f}')}",
        "label": label,
        "name": name or label,
        "city": city,
        "state": state,
        "country": country,
        "lat": round(lat, 6),
        "lng": round(lng, 6),
    }


def _format_nominatim_item(item: dict[str, Any]) -> dict[str, Any] | None:
    try:
        lat = float(item["lat"])
        lng = float(item["lon"])
    except (KeyError, TypeError, ValueError):
        return None

    addr = item.get("address") or {}
    city = addr.get("city") or addr.get("town") or addr.get("village") or addr.get("county") or ""
    state = addr.get("state") or ""
    country = addr.get("country") or ""
    display = item.get("display_name") or f"{lat:.4f}, {lng:.4f}"
    short_parts = [p for p in [item.get("name") or city, state, country] if p]
    label = ", ".join(dict.fromkeys(short_parts)) if short_parts else display

    return {
        "id": f"nominatim:{item.get('place_id', f'{lat:.4f},{lng:.4f}')}",
        "label": label,
        "name": item.get("name") or label,
        "city": city,
        "state": state,
        "country": country,
        "lat": round(lat, 6),
        "lng": round(lng, 6),
    }


def search_places(query: str, limit: int = 6) -> list[dict[str, Any]]:
    """Search places matching `query`, supporting coordinates, Photon, and Nominatim fallback."""
    cleaned = query.strip()
    if len(cleaned) < 2:
        return []

    coord_match = COORD_RE.match(cleaned)
    if coord_match:
        lat, lng = float(coord_match.group(1)), float(coord_match.group(2))
        if -90 <= lat <= 90 and -180 <= lng <= 180:
            return [
                {
                    "id": f"coord:{lat:.5f},{lng:.5f}",
                    "label": f"{lat:.4f}, {lng:.4f}",
                    "name": f"{lat:.4f}, {lng:.4f}",
                    "city": "",
                    "state": "",
                    "country": "",
                    "lat": round(lat, 6),
                    "lng": round(lng, 6),
                }
            ]

    cache_key = "geo:" + hashlib.md5(f"{cleaned.lower()}:{limit}".encode()).hexdigest()
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    results: list[dict[str, Any]] = []
    # 1. Primary: Photon Komoot (built for autocomplete)
    try:
        resp = requests.get(
            f"{settings.PHOTON_BASE_URL}/api/",
            params={"q": cleaned, "limit": limit, "lang": "en"},
            headers={"User-Agent": USER_AGENT},
            timeout=settings.HTTP_TIMEOUT_SECONDS,
        )
        if resp.ok:
            data = resp.json()
            for feat in data.get("features", []):
                parsed = _format_photon_feature(feat)
                if parsed:
                    results.append(parsed)
    except requests.RequestException:
        pass

    # 2. Fallback: Nominatim
    if not results:
        try:
            resp = requests.get(
                f"{settings.NOMINATIM_BASE_URL}/search",
                params={
                    "q": cleaned,
                    "format": "jsonv2",
                    "addressdetails": 1,
                    "limit": limit,
                },
                headers={"User-Agent": USER_AGENT},
                timeout=settings.HTTP_TIMEOUT_SECONDS,
            )
            if resp.ok:
                for item in resp.json():
                    parsed = _format_nominatim_item(item)
                    if parsed:
                        results.append(parsed)
        except requests.RequestException as exc:
            raise GeocodingError(f"Unable to reach geocoding providers: {exc}") from exc

    # Deduplicate near-identical labels
    deduped: list[dict[str, Any]] = []
    seen_labels: set[str] = set()
    for item in results:
        key = item["label"].lower()
        if key not in seen_labels:
            seen_labels.add(key)
            deduped.append(item)

    cache.set(cache_key, deduped[:limit], timeout=3600)
    return deduped[:limit]


def resolve_location(query: str) -> dict[str, Any]:
    """Resolve a free-text place string or 'lat, lng' into a single geocoded location."""
    matches = search_places(query, limit=1)
    if not matches:
        raise GeocodingError(f"Could not geocode location: '{query}'. Please select a suggested place.")
    return matches[0]
