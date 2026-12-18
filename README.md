# EV Charge Pakistan — Intelligent EV Charging Point Allocator

A zero-cost, full-stack EV charging station discovery, route planning, and smart allocation platform tailored for Pakistan's EV network.

## Zero-Budget Architecture (Works Without Paid APIs or Credit Cards)

| Layer | Default Zero-Cost Technology | Optional Free Upgrade |
| :--- | :--- | :--- |
| **Maps & Clustering** | **Leaflet + `leaflet.markercluster`** (CartoDB Dark Matter & OpenStreetMap tiles) | Google Maps Demo Key (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`) |
| **Routing & ETAs** | **OSRM Public API** (`router.project-osrm.org`) + Haversine fallback | Google Routes API via Demo Key |
| **Geocoding** | **Nominatim** + **Photon** (Pakistan-scoped) | Google Geocoding via Demo Key |
| **Station Data** | **OSM Overpass API** + **Verified Public PK Registry** | Open Charge Map (`OPEN_CHARGE_MAP_API_KEY`), OCPI 2.2.1, OCPP 1.6J/2.0.1 webhooks |
| **Database** | **Embedded PostgreSQL (`@electric-sql/pglite`)** persisted at `./.data/pg` | Local PostgreSQL + PostGIS or Supabase Free Tier (`DATABASE_URL`) |

## Data Transparency Guarantee
- Stations without an authorized OCPI/OCPP live feed display **`Live status unavailable`** (`UNKNOWN`) rather than fabricated occupancy.
- Charging durations are explicitly labeled as **Vehicle Profile Estimates**, separate from operator-provided figures.
- Unverified tariffs show **`Price unverified by operator`** rather than invented PKR pricing.

## Quick Start

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

### Demo Accounts (Built-In Local Auth)
- **Driver:** `driver@evcharge.pk` / `Driver@123`
- **Operator:** `operator@evcharge.pk` / `Operator@123`
- **Admin:** `admin@evcharge.pk` / `Admin@123`

## Verification & Tests

```bash
npx tsc --noEmit
npm test
npm run build
```
