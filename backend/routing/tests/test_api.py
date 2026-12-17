from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient


def _mock_osrm_routes(*args, **kwargs):
    from routing.services.geometry import compute_cumulative_profile

    specs = [
        ("route-1", "via I-80 W", [[-87.63, 41.88], [-90.0, 41.7], [-93.62, 41.58]], 160934.0, 6000.0),
        ("route-2", "via I-88 W", [[-87.63, 41.88], [-90.2, 42.4], [-93.62, 41.58]], 168980.0, 6400.0),
        ("route-3", "via I-74 W", [[-87.63, 41.88], [-89.6, 40.7], [-93.62, 41.58]], 180000.0, 7000.0),
    ]
    out = []
    for rid, label, coords, dist_m, dur_s in specs:
        out.append(
            {
                "route_id": rid,
                "corridor_label": label,
                "coords": coords,
                "profile": compute_cumulative_profile(coords, total_distance_m=dist_m, total_duration_s=dur_s),
                "distance_m": dist_m,
                "duration_s": dur_s,
            }
        )
    return out


def _mock_weather_map(points, forecast_days=10):
    from datetime import datetime, timezone
    from routing.services.weather import _cell_key

    times = [f"2026-12-15T{h:02d}:00" for h in range(24)] + [f"2026-12-16T{h:02d}:00" for h in range(24)] + [
        f"2026-12-17T{h:02d}:00" for h in range(24)
    ]
    epochs = [datetime.fromisoformat(ts).replace(tzinfo=timezone.utc).timestamp() for ts in times]

    res = {}
    for lat, lng in points:
        cell = _cell_key(lat, lng)
        cell_lat, cell_lng = cell
        # Put high wind (40 mph) along route-1 middle (~41.5N, -90.0W) so load > 40k lb escalates it!
        is_windy_corridor = abs(cell_lat - 41.5) < 0.25 and abs(cell_lng - (-90.0)) < 0.25
        wind_val = 40.0 if is_windy_corridor else 12.0
        res[cell] = {
            "epochs": epochs,
            "times": times,
            "wind_speed_10m": [wind_val] * len(times),
            "wind_gusts_10m": [wind_val + 5.0] * len(times),
            "rain": [0.0] * len(times),
            "showers": [0.0] * len(times),
            "snowfall": [0.0] * len(times),
            "temperature_2m": [38.0] * len(times),
            "weather_code": [3] * len(times),
        }
    return res


class RoutingAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_health_endpoint(self):
        resp = self.client.get("/api/health/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"status": "ok"})

    @patch("routing.views.fetch_weather_for_points", side_effect=_mock_weather_map)
    @patch("routing.views.fetch_three_routes", side_effect=_mock_osrm_routes)
    def test_analyze_routes_respects_load_rule_and_returns_48h_heatmap(self, _mock_routes, _mock_wx):
        payload = {
            "origin_coords": {"lat": 41.88, "lng": -87.63, "label": "Chicago, IL"},
            "destination_coords": {"lat": 41.58, "lng": -93.62, "label": "Des Moines, IA"},
            "departure_time": "2026-12-15T06:00:00Z",
            "load_weight_lb": 45000,
            "sample_interval_miles": 25,
        }
        resp = self.client.post("/api/routes/analyze/", data=payload, format="json")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()

        self.assertEqual(len(body["routes"]), 3)
        # route-1 has 40 mph wind + 45,000 lb load -> Severe, so route-2 (12 mph wind) should rank #1!
        self.assertEqual(body["routes"][0]["route_id"], "route-2")
        self.assertTrue(body["routes"][0]["recommended"])
        self.assertEqual(body["routes"][0]["rank"], 1)

        route1 = next(r for r in body["routes"] if r["route_id"] == "route-1")
        self.assertGreater(route1["summary"]["severe_miles"], 0)

        # Heatmap has 49 frames (0..48 hours)
        self.assertEqual(len(body["heatmap"]["frames"]), 49)
        self.assertEqual(body["heatmap"]["frames"][0]["hour_offset"], 0)
        self.assertEqual(body["heatmap"]["frames"][48]["hour_offset"], 48)
