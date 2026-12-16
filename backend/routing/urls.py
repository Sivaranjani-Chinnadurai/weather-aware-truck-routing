from django.urls import path

from . import auth_views, views

urlpatterns = [
    path("health/", views.health_check, name="health-check"),
    path("geocode/", views.geocode_search, name="geocode-search"),
    path("routes/analyze/", views.analyze_routes, name="analyze-routes"),
    path("auth/register/", auth_views.register_view, name="auth-register"),
    path("auth/login/", auth_views.login_view, name="auth-login"),
    path("auth/logout/", auth_views.logout_view, name="auth-logout"),
    path("auth/profile/", auth_views.profile_view, name="auth-profile"),
    path("auth/trips/", auth_views.saved_trips_view, name="auth-trips"),
    path("auth/trips/<int:trip_id>/", auth_views.delete_saved_trip_view, name="auth-trip-delete"),
]
