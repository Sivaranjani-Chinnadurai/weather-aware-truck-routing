"""Database models for driver profiles and saved weather-route trips."""

from django.conf import settings
from django.db import models


class DriverProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="driver_profile",
    )
    full_name = models.CharField(max_length=150, blank=True)
    company_name = models.CharField(max_length=150, blank=True)
    cdl_number = models.CharField(max_length=60, blank=True)
    home_base = models.CharField(max_length=150, blank=True)
    default_load_weight_lb = models.PositiveIntegerField(default=42000)
    preferred_sample_interval = models.PositiveSmallIntegerField(default=25)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"DriverProfile({self.user.username})"


class SavedTrip(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="saved_trips",
    )
    origin_label = models.CharField(max_length=255)
    origin_lat = models.FloatField()
    origin_lng = models.FloatField()
    destination_label = models.CharField(max_length=255)
    destination_lat = models.FloatField()
    destination_lng = models.FloatField()
    load_weight_lb = models.PositiveIntegerField()
    sample_interval_miles = models.PositiveSmallIntegerField(default=25)
    recommended_corridor = models.CharField(max_length=255, blank=True)
    recommended_risk_level = models.CharField(max_length=40, blank=True)
    distance_miles = models.FloatField(default=0.0)
    duration_seconds = models.FloatField(default=0.0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"SavedTrip({self.origin_label} -> {self.destination_label})"
