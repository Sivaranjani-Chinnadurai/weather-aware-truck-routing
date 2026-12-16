"""Root URL configuration for the Weather-Aware Truck Routing backend."""

from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.generic import TemplateView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("routing.urls")),
]

# When built frontend/dist is present (single-container production deploy), serve index.html
if settings.FRONTEND_DIST_DIR.exists():
    urlpatterns += [
        re_path(r"^(?!api/|admin/|assets/).*$", TemplateView.as_view(template_name="index.html")),
    ]
