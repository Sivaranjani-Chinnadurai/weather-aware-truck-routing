# Spotter RouteShield — Weather-Aware Truck Routing

A full-stack **React + Django** web application that helps truck drivers and dispatchers choose the safest, most time-efficient route based on **real-time route weather forecasts**, **truck load weight escalation rules**, and **ETA-synchronized checkpoint sampling**.

---

## Core Capabilities

- **3 Route Options via Routing API (OSRM)**:
  - Queries `router.project-osrm.org` with `alternatives=3` and road-speed-aware segment annotations (`distance`, `duration`).
  - Automatically probes perpendicular lateral via-waypoints when OSRM returns fewer than 3 distinct highway corridors, ensuring 3 genuine route options when available.
- **ETA-Synchronized Checkpoint Sampling (`10 / 25 / 50 miles`)**:
  - Samples checkpoints every **10**, **25**, or **50** miles along each route using the truck's cumulative estimated arrival time (`departure_time + eta_seconds`).
  - Queries **Open-Meteo** hourly forecasts (`wind_speed_10m`, `wind_gusts_10m`, `rain`, `showers`, `snowfall`, `temperature_2m`, `weather_code`) in deduplicated spatial batches with 15-minute in-memory caching and linear temporal interpolation between forecast hours.
- **Exact Risk & Load Weight Rules**:
  - **Wind**: `<25 mph` Low · `25–34` Moderate · `35–44` High · `45–54` Severe · `≥55 mph` No Travel
  - **Rain**: `<0.10 in/hr` Low · `0.10–0.25` Moderate · `0.25–0.50` High · `0.50–1.00` Severe · `>1.00` No Travel
  - **Snow**: `<0.5 in/hr` Low · `0.5–1.0` Moderate · `1.0–2.0` High · `2.0–3.0` Severe · `>3.0` No Travel
  - **Load Escalation Rules**:
    - `≥55 mph` → **No Travel** for any load
    - `45–54 mph` + `>30,000 lb` → **No Travel**
    - `35–44 mph` + `>40,000 lb` → **Severe**
- **Deterministic Route Recommendation**:
  - Ranks routes in strict priority order:
    1. Avoid **No Travel** miles & fewest **Severe** miles
    2. Fewest **High** miles
    3. Lowest distance-weighted average risk
    4. Shortest travel time
- **60fps WebGL Map & 0–48 Hour Corridor Weather Heatmap (MapLibre GL JS)**:
  - Displays all 3 routes simultaneously (with risk-colored segments on the selected route), interactive checkpoints with full weather & rule popups, origin/destination pins, and a live truck position marker.
  - Features a **0–48 hour forecast slider** with Play/Pause animation and layer switching (`Combined Risk`, `Wind`, `Rain`, `Snow`).

---

## Architecture

```text
├── backend/
│   ├── config/                 # Django settings, URLs, WSGI + WhiteNoise SPA serving
│   ├── routing/
│   │   ├── services/
│   │   │   ├── geocoding.py    # Photon Komoot autocomplete + Nominatim fallback + caching
│   │   │   ├── osrm.py         # 3-route OSRM generator + lateral corridor fallback
│   │   │   ├── geometry.py     # Haversine, ETA profile, 10/25/50 mi sampler, corridor grid
│   │   │   ├── weather.py      # Open-Meteo parallel batched client + 0-48h heatmap builder
│   │   │   └── risk.py         # Weather thresholds, load rules, summary & 4-tier ranker
│   │   ├── tests/              # Unit & API integration tests
│   │   ├── serializers.py
│   │   └── views.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/client.ts       # Typed REST client
│   │   ├── components/
│   │   │   ├── TripForm.tsx
│   │   │   ├── LocationInput.tsx
│   │   │   ├── RouteCard.tsx
│   │   │   ├── CheckpointList.tsx
│   │   │   ├── RouteMap.tsx    # MapLibre GL JS WebGL map & heatmap
│   │   │   ├── ForecastSlider.tsx
│   │   │   └── RiskLegendModal.tsx
│   │   └── App.tsx
│   └── package.json
├── Dockerfile                  # Single-container production image (React dist + Django)
├── docker-compose.yml          # Multi-container local setup (Nginx + Gunicorn)
├── render.yaml                 # Render Blueprint for instant hosted deployment
└── LOOM_WALKTHROUGH_SCRIPT.md  # 5–10 min demo script
```

**Zero API keys required**: Uses OpenStreetMap/Photon/Nominatim (geocoding), OSRM (routing), Open-Meteo (weather), and OpenFreeMap vector tiles.

---

## Local Development Setup

### Prerequisites
- Python 3.10+
- Node.js 18+

### 1. Start the Django Backend

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
python manage.py migrate
python manage.py test routing
python manage.py runserver 8010
```

### 2. Start the React Frontend

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8010`.

---

## Running Tests & Production Build Check

```bash
# Backend unit & API tests
cd backend
python manage.py test routing

# Frontend TypeScript & Vite production build
cd frontend
npm run build
```

---

## API Reference

### `GET /api/health/`
Returns `{"status": "ok"}`.

### `GET /api/geocode/?q=Chicago&limit=6`
Returns autocomplete place suggestions (`id`, `label`, `lat`, `lng`, `city`, `state`, `country`).

### `POST /api/routes/analyze/`
Analyzes 3 routes, samples checkpoints, applies risk/load rules, ranks routes, and builds 49 hourly corridor heatmap frames (`0..48h`).

### Authentication & Driver Profile Endpoints
- `POST /api/auth/register/` — Create a driver account (`username`, `email`, `password`, and optional fleet/load defaults) and receive an auth token.
- `POST /api/auth/login/` — Sign in using username or email + password.
- `POST /api/auth/logout/` — Revoke the current auth token.
- `GET / PATCH /api/auth/profile/` — Retrieve or update driver profile, default load weight, and saved corridors.
- `GET / POST /api/auth/trips/` & `DELETE /api/auth/trips/<id>/` — Save and manage bookmarked freight corridors.

Example payload:
```json
{
  "origin": "Chicago, IL",
  "destination": "Denver, CO",
  "departure_time": "2026-12-15T15:00:00Z",
  "load_weight_lb": 42000,
  "sample_interval_miles": 25
}
```

---

## Deployment (Hosted Deliverable)

### Option A: Render (Recommended — One-Click via `render.yaml`)
1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and connect your GitHub repository.
3. Render detects `render.yaml` + root `Dockerfile`, builds the React bundle, collects static files, and deploys Django + Gunicorn + WhiteNoise as a single hosted web service.

### Option B: Docker Compose
```bash
docker compose up --build
```
App runs at [http://localhost:3000](http://localhost:3000).
