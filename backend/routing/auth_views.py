"""Authentication, driver profile, and saved-trip REST endpoints."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import DriverProfile, SavedTrip

User = get_user_model()


def serialize_user(user) -> dict:
    profile, _ = DriverProfile.objects.get_or_create(user=user)
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "full_name": profile.full_name or user.get_full_name() or user.username,
        "company_name": profile.company_name,
        "cdl_number": profile.cdl_number,
        "home_base": profile.home_base,
        "default_load_weight_lb": profile.default_load_weight_lb,
        "preferred_sample_interval": profile.preferred_sample_interval,
        "date_joined": user.date_joined.isoformat(),
    }


def serialize_saved_trip(trip: SavedTrip) -> dict:
    return {
        "id": trip.id,
        "origin_label": trip.origin_label,
        "origin_lat": trip.origin_lat,
        "origin_lng": trip.origin_lng,
        "destination_label": trip.destination_label,
        "destination_lat": trip.destination_lat,
        "destination_lng": trip.destination_lng,
        "load_weight_lb": trip.load_weight_lb,
        "sample_interval_miles": trip.sample_interval_miles,
        "recommended_corridor": trip.recommended_corridor,
        "recommended_risk_level": trip.recommended_risk_level,
        "distance_miles": trip.distance_miles,
        "duration_seconds": trip.duration_seconds,
        "created_at": trip.created_at.isoformat(),
    }


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(min_length=3, max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(min_length=6, max_length=128, write_only=True)
    full_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    company_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    cdl_number = serializers.CharField(required=False, allow_blank=True, max_length=60)
    home_base = serializers.CharField(required=False, allow_blank=True, max_length=150)
    default_load_weight_lb = serializers.IntegerField(min_value=0, max_value=200000, default=42000)
    preferred_sample_interval = serializers.ChoiceField(choices=[10, 25, 50], default=25)

    def validate_username(self, value: str) -> str:
        cleaned = value.strip()
        if " " in cleaned:
            raise serializers.ValidationError("Username cannot contain spaces.")
        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError("This username is already taken.")
        return cleaned

    def validate_email(self, value: str) -> str:
        cleaned = value.strip().lower()
        if User.objects.filter(email__iexact=cleaned).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return cleaned


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=255)
    password = serializers.CharField(max_length=128, write_only=True)


class ProfileUpdateSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)
    full_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    company_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    cdl_number = serializers.CharField(required=False, allow_blank=True, max_length=60)
    home_base = serializers.CharField(required=False, allow_blank=True, max_length=150)
    default_load_weight_lb = serializers.IntegerField(min_value=0, max_value=200000, required=False)
    preferred_sample_interval = serializers.ChoiceField(choices=[10, 25, 50], required=False)


class SavedTripCreateSerializer(serializers.Serializer):
    origin_label = serializers.CharField(max_length=255)
    origin_lat = serializers.FloatField(min_value=-90.0, max_value=90.0)
    origin_lng = serializers.FloatField(min_value=-180.0, max_value=180.0)
    destination_label = serializers.CharField(max_length=255)
    destination_lat = serializers.FloatField(min_value=-90.0, max_value=90.0)
    destination_lng = serializers.FloatField(min_value=-180.0, max_value=180.0)
    load_weight_lb = serializers.IntegerField(min_value=0, max_value=200000)
    sample_interval_miles = serializers.ChoiceField(choices=[10, 25, 50])
    recommended_corridor = serializers.CharField(required=False, allow_blank=True, max_length=255)
    recommended_risk_level = serializers.CharField(required=False, allow_blank=True, max_length=40)
    distance_miles = serializers.FloatField(min_value=0.0, default=0.0)
    duration_seconds = serializers.FloatField(min_value=0.0, default=0.0)


@api_view(["POST"])
def register_view(request):
    serializer = RegisterSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {"detail": "Please correct the highlighted fields.", "errors": serializer.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )

    data = serializer.validated_data
    try:
        with transaction.atomic():
            user = User.objects.create_user(
                username=data["username"],
                email=data["email"],
                password=data["password"],
            )
            DriverProfile.objects.create(
                user=user,
                full_name=(data.get("full_name") or "").strip(),
                company_name=(data.get("company_name") or "").strip(),
                cdl_number=(data.get("cdl_number") or "").strip(),
                home_base=(data.get("home_base") or "").strip(),
                default_load_weight_lb=data["default_load_weight_lb"],
                preferred_sample_interval=data["preferred_sample_interval"],
            )
            token = Token.objects.create(user=user)
    except IntegrityError:
        return Response(
            {"detail": "Username or email is already registered."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    return Response(
        {"token": token.key, "user": serialize_user(user)},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
def login_view(request):
    # Support identifier, username, or email keys seamlessly
    payload = dict(request.data)
    if "identifier" not in payload:
        payload["identifier"] = payload.get("username") or payload.get("email") or ""

    serializer = LoginSerializer(data=payload)
    if not serializer.is_valid():
        return Response(
            {"detail": "Username/email and password are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    identifier = serializer.validated_data["identifier"].strip()
    password = serializer.validated_data["password"]

    user = User.objects.filter(
        Q(username__iexact=identifier) | Q(email__iexact=identifier)
    ).first()

    if user is None or not user.check_password(password) or not user.is_active:
        return Response(
            {"detail": "Invalid username/email or password."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": serialize_user(user)})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout_view(request):
    if request.auth:
        request.auth.delete()
    return Response({"detail": "Signed out successfully."})


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def profile_view(request):
    user = request.user
    profile, _ = DriverProfile.objects.get_or_create(user=user)

    if request.method == "PATCH":
        serializer = ProfileUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"detail": "Invalid profile update.", "errors": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        data = serializer.validated_data
        if "email" in data:
            new_email = data["email"].strip().lower()
            if User.objects.filter(email__iexact=new_email).exclude(pk=user.pk).exists():
                return Response(
                    {"detail": "Another account is already using that email."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.email = new_email
            user.save(update_fields=["email"])

        for field in (
            "full_name",
            "company_name",
            "cdl_number",
            "home_base",
            "default_load_weight_lb",
            "preferred_sample_interval",
        ):
            if field in data:
                val = data[field]
                setattr(profile, field, val.strip() if isinstance(val, str) else val)
        profile.save()

    trips = SavedTrip.objects.filter(user=user)[:20]
    return Response(
        {
            "user": serialize_user(user),
            "saved_trips": [serialize_saved_trip(t) for t in trips],
        }
    )


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def saved_trips_view(request):
    if request.method == "GET":
        trips = SavedTrip.objects.filter(user=request.user)[:20]
        return Response({"saved_trips": [serialize_saved_trip(t) for t in trips]})

    serializer = SavedTripCreateSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {"detail": "Invalid trip payload.", "errors": serializer.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )

    trip = SavedTrip.objects.create(user=request.user, **serializer.validated_data)
    return Response({"trip": serialize_saved_trip(trip)}, status=status.HTTP_201_CREATED)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def delete_saved_trip_view(request, trip_id: int):
    deleted, _ = SavedTrip.objects.filter(id=trip_id, user=request.user).delete()
    if not deleted:
        return Response({"detail": "Saved trip not found."}, status=status.HTTP_404_NOT_FOUND)
    return Response(status=status.HTTP_204_NO_CONTENT)
