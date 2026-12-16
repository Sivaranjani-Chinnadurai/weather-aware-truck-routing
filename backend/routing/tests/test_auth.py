from django.test import TestCase
from rest_framework.test import APIClient


class AuthAndProfileTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_register_login_profile_and_saved_trips_flow(self):
        # 1. Register new driver account
        reg_resp = self.client.post(
            "/api/auth/register/",
            data={
                "username": "driver_alex",
                "email": "Alex@SpotterFleet.com",
                "password": "StrongPassword123",
                "full_name": "Alex Rivera",
                "company_name": "Spotter Freight",
                "home_base": "Chicago, IL",
                "default_load_weight_lb": 44000,
                "preferred_sample_interval": 10,
            },
            format="json",
        )
        self.assertEqual(reg_resp.status_code, 201)
        reg_body = reg_resp.json()
        self.assertIn("token", reg_body)
        self.assertEqual(reg_body["user"]["username"], "driver_alex")
        self.assertEqual(reg_body["user"]["email"], "alex@spotterfleet.com")
        self.assertEqual(reg_body["user"]["default_load_weight_lb"], 44000)

        # 2. Login via email (case-insensitive)
        login_resp = self.client.post(
            "/api/auth/login/",
            data={"identifier": "alex@spotterfleet.com", "password": "StrongPassword123"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, 200)
        token = login_resp.json()["token"]

        # 3. Profile requires auth
        unauth_resp = self.client.get("/api/auth/profile/")
        self.assertEqual(unauth_resp.status_code, 401)

        # 4. Authenticated profile fetch & update
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        patch_resp = self.client.patch(
            "/api/auth/profile/",
            data={"company_name": "Spotter Prime Logistics", "default_load_weight_lb": 38000},
            format="json",
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.json()["user"]["company_name"], "Spotter Prime Logistics")
        self.assertEqual(patch_resp.json()["user"]["default_load_weight_lb"], 38000)

        # 5. Save & delete a trip on profile
        trip_resp = self.client.post(
            "/api/auth/trips/",
            data={
                "origin_label": "Chicago, IL",
                "origin_lat": 41.88,
                "origin_lng": -87.63,
                "destination_label": "Denver, CO",
                "destination_lat": 39.74,
                "destination_lng": -104.99,
                "load_weight_lb": 38000,
                "sample_interval_miles": 25,
                "recommended_corridor": "via I-80 W",
                "recommended_risk_level": "Low",
                "distance_miles": 1004.2,
                "duration_seconds": 51800.0,
            },
            format="json",
        )
        self.assertEqual(trip_resp.status_code, 201)
        trip_id = trip_resp.json()["trip"]["id"]

        del_resp = self.client.delete(f"/api/auth/trips/{trip_id}/")
        self.assertEqual(del_resp.status_code, 204)

        # 6. Logout invalidates token
        out_resp = self.client.post("/api/auth/logout/")
        self.assertEqual(out_resp.status_code, 200)
        self.assertEqual(self.client.get("/api/auth/profile/").status_code, 401)
