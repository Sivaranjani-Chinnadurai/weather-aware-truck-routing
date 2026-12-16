"""DRF request serializers for route weather analysis."""

from __future__ import annotations

from datetime import timezone
from rest_framework import serializers


class CoordinateInputSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90.0, max_value=90.0)
    lng = serializers.FloatField(min_value=-180.0, max_value=180.0)
    label = serializers.CharField(required=False, allow_blank=True, max_length=255)


class RouteAnalyzeRequestSerializer(serializers.Serializer):
    origin = serializers.CharField(required=False, allow_blank=True, max_length=255)
    destination = serializers.CharField(required=False, allow_blank=True, max_length=255)
    origin_coords = CoordinateInputSerializer(required=False, allow_null=True)
    destination_coords = CoordinateInputSerializer(required=False, allow_null=True)
    departure_time = serializers.DateTimeField()
    load_weight_lb = serializers.FloatField(min_value=0.0, max_value=200000.0)
    sample_interval_miles = serializers.ChoiceField(choices=[10, 25, 50], default=25)

    def validate_departure_time(self, value):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)

    def validate(self, attrs):
        if not attrs.get("origin_coords") and not (attrs.get("origin") or "").strip():
            raise serializers.ValidationError({"origin": "Origin address or coordinates are required."})
        if not attrs.get("destination_coords") and not (attrs.get("destination") or "").strip():
            raise serializers.ValidationError({"destination": "Destination address or coordinates are required."})
        return attrs
