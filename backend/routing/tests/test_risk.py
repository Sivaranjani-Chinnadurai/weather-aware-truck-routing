from django.test import SimpleTestCase

from routing.services.risk import (
    classify_rain,
    classify_snow,
    classify_wind_base,
    evaluate_checkpoint_risk,
    rank_routes,
)


class RiskClassificationTests(SimpleTestCase):
    def test_wind_thresholds(self):
        self.assertEqual(classify_wind_base(24.9), 0)
        self.assertEqual(classify_wind_base(25.0), 1)
        self.assertEqual(classify_wind_base(34.9), 1)
        self.assertEqual(classify_wind_base(35.0), 2)
        self.assertEqual(classify_wind_base(44.9), 2)
        self.assertEqual(classify_wind_base(45.0), 3)
        self.assertEqual(classify_wind_base(54.9), 3)
        self.assertEqual(classify_wind_base(55.0), 4)

    def test_rain_thresholds(self):
        self.assertEqual(classify_rain(0.09), 0)
        self.assertEqual(classify_rain(0.10), 1)
        self.assertEqual(classify_rain(0.24), 1)
        self.assertEqual(classify_rain(0.25), 2)
        self.assertEqual(classify_rain(0.49), 2)
        self.assertEqual(classify_rain(0.50), 3)
        self.assertEqual(classify_rain(1.00), 3)
        self.assertEqual(classify_rain(1.01), 4)

    def test_snow_thresholds(self):
        self.assertEqual(classify_snow(0.49), 0)
        self.assertEqual(classify_snow(0.50), 1)
        self.assertEqual(classify_snow(0.99), 1)
        self.assertEqual(classify_snow(1.00), 2)
        self.assertEqual(classify_snow(1.99), 2)
        self.assertEqual(classify_snow(2.00), 3)
        self.assertEqual(classify_snow(3.00), 3)
        self.assertEqual(classify_snow(3.01), 4)

    def test_load_weight_escalation_rules(self):
        # >=55 mph -> No Travel for even an empty truck
        r = evaluate_checkpoint_risk(wind_mph=55.0, rain_in_hr=0.0, snow_in_hr=0.0, load_weight_lb=0)
        self.assertEqual(r.risk_level, "No Travel")
        self.assertEqual(r.risk_score, 4)

        # 45-54 mph + <=30,000 lb -> Severe (base)
        r = evaluate_checkpoint_risk(wind_mph=48.0, rain_in_hr=0.0, snow_in_hr=0.0, load_weight_lb=30000)
        self.assertEqual(r.risk_level, "Severe")
        self.assertFalse(r.load_rule_applied)

        # 45-54 mph + >30,000 lb -> No Travel
        r = evaluate_checkpoint_risk(wind_mph=48.0, rain_in_hr=0.0, snow_in_hr=0.0, load_weight_lb=30001)
        self.assertEqual(r.risk_level, "No Travel")
        self.assertTrue(r.load_rule_applied)

        # 35-44 mph + <=40,000 lb -> High (base)
        r = evaluate_checkpoint_risk(wind_mph=38.0, rain_in_hr=0.0, snow_in_hr=0.0, load_weight_lb=40000)
        self.assertEqual(r.risk_level, "High")
        self.assertFalse(r.load_rule_applied)

        # 35-44 mph + >40,000 lb -> Severe
        r = evaluate_checkpoint_risk(wind_mph=38.0, rain_in_hr=0.0, snow_in_hr=0.0, load_weight_lb=40001)
        self.assertEqual(r.risk_level, "Severe")
        self.assertTrue(r.load_rule_applied)

    def test_route_ranking_priority_order(self):
        def make_route(rid, no_travel, severe, high, avg, dur):
            return {
                "route_id": rid,
                "summary": {
                    "no_travel_miles": no_travel,
                    "severe_miles": severe,
                    "high_miles": high,
                    "average_risk": avg,
                    "duration_seconds": dur,
                },
            }

        # 1. Fewer Severe miles wins over shorter duration
        ranked = rank_routes([
            make_route("fast-risky", 0, 25.0, 0.0, 0.4, 3600),
            make_route("safe-slower", 0, 0.0, 50.0, 0.9, 5000),
        ])
        self.assertEqual(ranked[0]["route_id"], "safe-slower")
        self.assertTrue(ranked[0]["recommended"])

        # 2. Tie on Severe miles -> fewer High miles wins
        ranked = rank_routes([
            make_route("more-high", 0, 10.0, 30.0, 0.5, 3600),
            make_route("less-high", 0, 10.0, 10.0, 0.8, 4200),
        ])
        self.assertEqual(ranked[0]["route_id"], "less-high")

        # 3. Tie on Severe & High -> lower average risk wins
        ranked = rank_routes([
            make_route("higher-avg", 0, 0.0, 0.0, 0.75, 3000),
            make_route("lower-avg", 0, 0.0, 0.0, 0.25, 3600),
        ])
        self.assertEqual(ranked[0]["route_id"], "lower-avg")

        # 4. Tie on all risk metrics -> shortest travel time wins
        ranked = rank_routes([
            make_route("longer", 0, 0.0, 0.0, 0.25, 4000),
            make_route("shorter", 0, 0.0, 0.0, 0.25, 3500),
        ])
        self.assertEqual(ranked[0]["route_id"], "shorter")
