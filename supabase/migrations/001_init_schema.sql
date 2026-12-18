-- ==============================================================================
-- EV CHARGE PAKISTAN — PostgreSQL + PostGIS Schema (Supabase & PG17 Compatible)
-- ==============================================================================
-- Note: For embedded PGlite mode, spatial queries automatically use indexed
-- lat/lng + Haversine SQL; when running on PostgreSQL + PostGIS / Supabase,
-- enable PostGIS below to unlock GEOGRAPHY(Point, 4326) + GIST queries.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. Operators
CREATE TABLE IF NOT EXISTS operators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  website TEXT,
  support_phone TEXT,
  support_email TEXT,
  integration_type TEXT NOT NULL CHECK (integration_type IN ('ocpi', 'ocpp', 'open_data', 'manual')),
  ocpi_party_id TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'driver' CHECK (role IN ('driver', 'operator', 'admin')),
  operator_id UUID REFERENCES operators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Vehicles & Catalog
CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  is_catalog BOOLEAN NOT NULL DEFAULT FALSE,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  variant TEXT,
  year INTEGER,
  battery_capacity_kwh NUMERIC(6,2) NOT NULL CHECK (battery_capacity_kwh > 0),
  supported_connectors TEXT[] NOT NULL,
  max_ac_kw NUMERIC(6,2) NOT NULL DEFAULT 7.4,
  max_dc_kw NUMERIC(6,2) NOT NULL DEFAULT 0,
  current_soc_pct INTEGER NOT NULL DEFAULT 25 CHECK (current_soc_pct BETWEEN 0 AND 100),
  target_soc_pct INTEGER NOT NULL DEFAULT 80 CHECK (target_soc_pct BETWEEN 1 AND 100),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Charging Stations
CREATE TABLE IF NOT EXISTS charging_stations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operator_id UUID REFERENCES operators(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  province TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  opening_hours JSONB NOT NULL DEFAULT '{"summary":"Hours unverified"}'::jsonb,
  is_24_7 BOOLEAN NOT NULL DEFAULT FALSE,
  contact_phone TEXT,
  amenities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  data_source TEXT NOT NULL CHECK (
    data_source IN ('ocpi', 'ocpp', 'open_charge_map', 'osm_overpass', 'google_places', 'operator_portal', 'verified_public_registry')
  ),
  source_url TEXT,
  external_source_id TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (
    verification_status IN ('verified', 'community_reported', 'unverified')
  ),
  live_status_supported BOOLEAN NOT NULL DEFAULT FALSE,
  reliability_score NUMERIC(4,2) NOT NULL DEFAULT 0.70,
  last_verified_at TIMESTAMPTZ,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (data_source, external_source_id)
);

CREATE INDEX IF NOT EXISTS idx_stations_location ON charging_stations USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_stations_city ON charging_stations (city);
CREATE INDEX IF NOT EXISTS idx_stations_active ON charging_stations (is_active);

-- 5. Charging Connectors
CREATE TABLE IF NOT EXISTS charging_connectors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  station_id UUID NOT NULL REFERENCES charging_stations(id) ON DELETE CASCADE,
  evse_uid TEXT,
  connector_type TEXT NOT NULL CHECK (
    connector_type IN ('CCS2', 'TYPE_2', 'CHADEMO', 'GBT_DC', 'GBT_AC', 'CCS1', 'TYPE_1')
  ),
  current_type TEXT NOT NULL CHECK (current_type IN ('AC', 'DC')),
  max_power_kw NUMERIC(6,2) NOT NULL CHECK (max_power_kw > 0),
  quantity INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (
    status IN ('AVAILABLE', 'OCCUPIED', 'CHARGING', 'OUT_OF_SERVICE', 'UNKNOWN')
  ),
  status_source TEXT NOT NULL DEFAULT 'unavailable' CHECK (
    status_source IN ('live_ocpi', 'live_ocpp', 'operator_manual', 'community', 'unavailable')
  ),
  last_status_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_connectors_station ON charging_connectors (station_id);

-- 6. Pricing Tariffs (PKR)
CREATE TABLE IF NOT EXISTS pricing_tariffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  station_id UUID NOT NULL REFERENCES charging_stations(id) ON DELETE CASCADE,
  connector_id UUID REFERENCES charging_connectors(id) ON DELETE SET NULL,
  currency TEXT NOT NULL DEFAULT 'PKR',
  price_per_kwh NUMERIC(10,2),
  session_fee_pkr NUMERIC(10,2) DEFAULT 0,
  idle_fee_per_min_pkr NUMERIC(10,2) DEFAULT 0,
  pricing_notes TEXT,
  source TEXT NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Availability Updates Audit Log
CREATE TABLE IF NOT EXISTS availability_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connector_id UUID NOT NULL REFERENCES charging_connectors(id) ON DELETE CASCADE,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  source TEXT NOT NULL,
  raw_payload JSONB,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Charging Sessions
CREATE TABLE IF NOT EXISTS charging_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  station_id UUID NOT NULL REFERENCES charging_stations(id) ON DELETE CASCADE,
  connector_id UUID REFERENCES charging_connectors(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  energy_kwh NUMERIC(8,2),
  start_soc_pct INTEGER,
  end_soc_pct INTEGER,
  total_cost_pkr NUMERIC(10,2),
  source TEXT NOT NULL DEFAULT 'manual'
);

-- 9. User Reports
CREATE TABLE IF NOT EXISTS user_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  station_id UUID NOT NULL REFERENCES charging_stations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  reporter_email TEXT,
  report_type TEXT NOT NULL CHECK (
    report_type IN ('wrong_location', 'wrong_status', 'wrong_price', 'out_of_service', 'duplicate', 'missing_info')
  ),
  description TEXT NOT NULL,
  reported_status TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- 10. Saved Stations
CREATE TABLE IF NOT EXISTS saved_stations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  station_id UUID NOT NULL REFERENCES charging_stations(id) ON DELETE CASCADE,
  label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, station_id)
);

-- 11. Ingestion Runs
CREATE TABLE IF NOT EXISTS ingestion_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  adapter_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed')),
  fetched_count INTEGER NOT NULL DEFAULT 0,
  upserted_count INTEGER NOT NULL DEFAULT 0,
  deduped_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);
