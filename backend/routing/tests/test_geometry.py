from django.test import SimpleTestCase

from routing.services.geometry import (
    build_corridor_grid,
    compute_cumulative_profile,
    haversine_miles,
    sample_route_checkpoints,
)


class GeometryTests(SimpleTestCase):
    def test_haversine_known_distance(self):
        # Chicago to Milwaukee ~ 82-92 straight-line miles
        dist = haversine_miles(41.8781, -87.6298, 43.0389, -87.9065)
        self.assertTrue(78.0 < dist < 86.0)

    def test_checkpoint_sampling_intervals_and_segment_sum(self):
        # ~130 mile straight east-west line around 40N
        coords = [[-90.0, 40.0], [-88.8, 40.0], [-87.5, 40.0]]
        profile = compute_cumulative_profile(coords, total_distance_m=132.0 / 0.000621371192, total_duration_s=7200.0)

        for interval in (10, 25, 50):
            cps = sample_route_checkpoints(profile, interval)
            self.assertEqual(cps[0]["mile_marker"], 0.0)
            self.assertAlmostEqual(cps[-1]["mile_marker"], 132.0, places=1)
            self.assertEqual(cps[0]["eta_seconds"], 0.0)
            self.assertAlmostEqual(cps[-1]["eta_seconds"], 7200.0, places=1)
            total_seg = sum(cp["segment_miles"] for cp in cps)
            self.assertAlmostEqual(total_seg, 132.0, delta=0.2)

    def test_corridor_grid_bounded(self):
        coords = [[-87.63, 41.88], [-93.62, 41.58], [-104.99, 39.74]]
        profile = compute_cumulative_profile(coords)
        grid = build_corridor_grid([profile], max_points=60)
        self.assertGreater(len(grid), 5)
        self.assertLessEqual(len(grid), 60)
