# 5–10 Minute Loom Walkthrough Script

Use this structured checklist when recording your submission Loom video so every evaluation area (40% Logic, 40% UI/Map/Heatmap, 15% Code Quality, 5% Docs) is covered clearly.

---

## 1. Introduction & Architecture Overview (~1 min)
- Open the hosted app and briefly explain the problem: truck drivers need to balance **weather hazards**, **load weight vulnerability**, and **travel time** across alternative corridors.
- Show the clean stack:
  - **Backend**: Django + DRF (`osrm.py`, `geometry.py`, `weather.py`, `risk.py`, `geocoding.py`)
  - **Frontend**: React + TypeScript + Tailwind + **MapLibre GL JS** (WebGL rendering)
  - Zero paid API keys needed: OSRM + Open-Meteo + Photon/Nominatim.

## 2. Trip Planning & 3-Route Generation (~1.5 min)
- Demonstrate entering **Origin & Destination** via autocomplete (or clicking a corridor preset like *Chicago → Denver* or *Seattle → Salt Lake City*).
- Point out the **Departure Date/Time**, **Load Weight (lb)**, and **10 / 25 / 50 mile sampling interval** selector.
- Click **Analyze Safest Routes** and highlight that 3 distinct road-network corridors appear simultaneously on the map.

## 3. ETA-Synchronized Checkpoints & Risk/Load Rules (~2.5 min)
- Open the **Rules** modal to show the exact Wind / Rain / Snow thresholds and Load Weight escalation rules.
- Click a checkpoint on the map (or in the **Checkpoints** tab):
  - Show that weather is evaluated at the truck's **estimated arrival time** at that mile marker (linearly interpolated from Open-Meteo hourly forecasts), not just departure time!
- Demonstrate **Load Weight Sensitivity**:
  - Change load weight from `15,000 lb` → `35,000 lb` → `45,000 lb` (or switch sampling interval `10 mi` / `25 mi` / `50 mi`) and explain how `45–54 mph + >30k lb → No Travel` and `35–44 mph + >40k lb → Severe` affect checkpoint risk and route ranking.
- Explain the 4-tier **Route Recommendation** card (`Severe mi` → `High mi` → `Avg Risk` → `Travel Time`) and proportional risk bar.

## 4. 0–48 Hour Corridor Heatmap Slider & Map Smoothness (~2 min)
- Scrub the **0–48 hour forecast slider** manually and hit **Play** to animate the storm/wind corridor over 48 hours.
- Switch heatmap metrics between **Risk**, **Wind**, **Rain**, and **Snow** and toggle Dark/Light map basemap.
- Point out the live **Truck @ +Xh** marker moving along the selected route in sync with the slider.

## 5. Code Quality & Automated Tests (~1–2 min)
- Briefly walk through `backend/routing/services/risk.py`, `weather.py` (spatial grid deduplication + parallel Open-Meteo batching + caching), and `frontend/src/components/RouteMap.tsx` (WebGL GeoJSON updates without re-renders).
- Mention or show `python manage.py test routing` passing all threshold, load-rule, geometry, and API tests.
