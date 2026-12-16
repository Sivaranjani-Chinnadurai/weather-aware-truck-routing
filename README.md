# Spotter RouteShield — Weather-Aware Truck Routing

A full-stack **React + Django** web application that helps commercial truck drivers and dispatchers choose the safest, most time-efficient corridor by combining **multi-route road geometry**, **ETA-synchronized weather forecasts**, **load-weight wind escalation rules**, and an **interactive 0–48 hour corridor weather heatmap**.

---

## Key Features

- **Multi-Route Generation (Up to 3 Corridors)**
  - Queries OSRM (`router.project-osrm.org`) with `alternatives=3` and segment-level distance/duration annotations.
  - Probes lateral highway corridors when fewer than 3 distinct routes are returned.
- **ETA-Synchronized Checkpoint Sampling (`10 / 25 / 50 miles`)**
  - Samples checkpoints every **10**, **25**, or **50** miles using cumulative road-speed arrival times (`departure_time + eta_seconds`).
  - Fetches Open-Meteo hourly forecasts (`wind_speed_10m`, `wind_gusts_10m`, `rain`, `showers`, `snowfall`, `temperature_2m`, `weather_code`) using spatial grid deduplication, 30-minute caching, and linear temporal interpolation.
- **Weather Risk & Load-Weight Rules**
  - **Wind:** `<25 mph` Low · `25–34` Moderate · `35–44` High · `45–54` Severe · `≥55 mph` No Travel
  - **Rain:** `<0.10 in/hr` Low · `0.10–0.25` Moderate · `0.25–0.50` High · `0.50–1.00` Severe · `>1.00` No Travel
  - **Snow:** `<0.5 in/hr` Low · `0.5–1.0` Moderate · `1.0–2.0` High · `2.0–3.0` Severe · `>3.0` No Travel
  - **Load Escalation:**
    - `≥55 mph` → **No Travel** for any load
    - `45–54 mph` + `>30,000 lb` → **No Travel**
    - `35–44 mph` + `>40,000 lb` → **Severe**
- **4-Tier Route Recommendation Engine**
  - Ranks routes by:
    1. Avoiding **No Travel** miles and minimizing **Severe** miles
    2. Fewest **High** miles
    3. Lowest distance-weighted average risk
    4. Shortest travel time
- **Interactive WebGL Map & 0–48h Corridor Forecast Heatmap**
  - Built on **MapLibre GL JS** + **OpenFreeMap** vector tiles (daylight and night modes, zero API keys required).
  - Displays all route options, risk-colored segments, interactive checkpoint popups, live truck position tracking, and a **0–48 hour** animated forecast slider (`Risk`, `Wind`, `Rain`, and `Snow` layers with color scale legend and hover readings).
- **Driver Accounts & Saved Corridors**
  - Token-authenticated Sign In, Account Creation, Driver Profile management, and saved corridor bookmarks.

---

## Project Structure

```text
├── backend/
│   ├── config/                 # Django settings, URLs, WSGI & static configuration
│   ├── routing/
│   │   ├── migrations/         # Database migrations (DriverProfile, SavedTrip)
│   │   ├── services/
│   │   │   ├── geocoding.py    # Photon autocomplete + Nominatim fallback + caching
│   │   │   ├── osrm.py         # 3-route OSRM client + lateral corridor probing
│   │   │   ├── geometry.py     # Haversine math, ETA interpolation, 10/25/50 mi sampling
│   │   │   ├── weather.py      # Open-Meteo batched client + 0–48h heatmap builder
│   │   │   └── risk.py         # Weather/load thresholds, summaries, and ranking logic
│   │   ├── tests/              # Unit & API integration tests
│   │   ├── auth_views.py       # Registration, login, logout, profile & saved trips
│   │   ├── models.py           # DriverProfile & SavedTrip models
│   │   ├── serializers.py      # Request validation serializers
│   │   └── views.py            # Geocoding & route analysis endpoints
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── api/                # Typed REST clients for routing & authentication
    │   ├── components/
    │   │   ├── LoginPage.tsx
    │   │   ├── RegisterPage.tsx
    │   │   ├── ProfilePage.tsx
    │   │   ├── TripForm.tsx
    │   │   ├── LocationInput.tsx
    │   │   ├── RouteCard.tsx
    │   │   ├── CheckpointList.tsx
    │   │   ├── RouteMap.tsx
    │   │   ├── ForecastSlider.tsx
    │   │   └── RiskLegendModal.tsx
    │   └── App.tsx
    └── package.json
```

---

## Local Setup

### Prerequisites
- Python 3.10+
- Node.js 18+

### 1. Backend (Django)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
python manage.py migrate
python manage.py test routing
python manage.py runserver 8010
```

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run build
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies `/api/*` requests to `http://127.0.0.1:8010`.

---

## API Reference

### Authentication & Profile
- `POST /api/auth/register/` — Create a driver account and return an auth token.
- `POST /api/auth/login/` — Sign in with username or email and password.
- `POST /api/auth/logout/` — Revoke the current auth token.
- `GET / PATCH /api/auth/profile/` — Retrieve or update driver profile details and saved corridors.
- `GET / POST /api/auth/trips/` & `DELETE /api/auth/trips/<id>/` — Manage saved freight corridors.

### Geocoding & Route Analysis
- `GET /api/health/` — Health check (`{"status": "ok"}`).
- `GET /api/geocode/?q=Chicago&limit=6` — Place autocomplete suggestions.
- `POST /api/routes/analyze/` — Evaluates up to 3 routes, checkpoints, risk/load rules, route rankings, and 49 hourly (`0–48h`) heatmap frames.

```json
{
  "origin": "Chicago, IL",
  "destination": "Denver, CO",
  "departure_time": "2026-12-16T15:00:00Z",
  "load_weight_lb": 42000,
  "sample_interval_miles": 25
}
```
