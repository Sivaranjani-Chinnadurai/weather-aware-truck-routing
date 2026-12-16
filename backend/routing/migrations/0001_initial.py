from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="DriverProfile",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("full_name", models.CharField(blank=True, max_length=150)),
                ("company_name", models.CharField(blank=True, max_length=150)),
                ("cdl_number", models.CharField(blank=True, max_length=60)),
                ("home_base", models.CharField(blank=True, max_length=150)),
                ("default_load_weight_lb", models.PositiveIntegerField(default=42000)),
                ("preferred_sample_interval", models.PositiveSmallIntegerField(default=25)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "user",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="driver_profile",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
        ),
        migrations.CreateModel(
            name="SavedTrip",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("origin_label", models.CharField(max_length=255)),
                ("origin_lat", models.FloatField()),
                ("origin_lng", models.FloatField()),
                ("destination_label", models.CharField(max_length=255)),
                ("destination_lat", models.FloatField()),
                ("destination_lng", models.FloatField()),
                ("load_weight_lb", models.PositiveIntegerField()),
                ("sample_interval_miles", models.PositiveSmallIntegerField(default=25)),
                ("recommended_corridor", models.CharField(blank=True, max_length=255)),
                ("recommended_risk_level", models.CharField(blank=True, max_length=40)),
                ("distance_miles", models.FloatField(default=0.0)),
                ("duration_seconds", models.FloatField(default=0.0)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="saved_trips",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "ordering": ["-created_at"],
            },
        ),
    ]
