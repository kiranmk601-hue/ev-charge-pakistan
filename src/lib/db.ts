import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { PAKISTAN_EV_CATALOG } from "@/data/pakistan-vehicles";
import { SEED_OPERATORS, VERIFIED_PAKISTAN_STATIONS } from "@/data/verified-pakistan-stations";
import { hashPassword } from "@/lib/auth";

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
}

export interface DbClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  mode: "pg_pool" | "pglite_disk" | "pglite_memory";
}

let cachedClient: Promise<DbClient> | null = null;

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS operators (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    website TEXT,
    support_phone TEXT,
    support_email TEXT,
    integration_type TEXT NOT NULL,
    ocpi_party_id TEXT,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'driver',
    operator_id TEXT REFERENCES operators(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS vehicles (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    is_catalog BOOLEAN NOT NULL DEFAULT FALSE,
    make TEXT NOT NULL,
    model TEXT NOT NULL,
    variant TEXT,
    year INTEGER,
    battery_capacity_kwh DOUBLE PRECISION NOT NULL,
    supported_connectors TEXT NOT NULL,
    max_ac_kw DOUBLE PRECISION NOT NULL DEFAULT 7.4,
    max_dc_kw DOUBLE PRECISION NOT NULL DEFAULT 0,
    current_soc_pct INTEGER NOT NULL DEFAULT 25,
    target_soc_pct INTEGER NOT NULL DEFAULT 80,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS charging_stations (
    id TEXT PRIMARY KEY,
    operator_id TEXT REFERENCES operators(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    province TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    opening_hours TEXT NOT NULL DEFAULT '{"summary":"Hours unverified"}',
    is_24_7 BOOLEAN NOT NULL DEFAULT FALSE,
    contact_phone TEXT,
    amenities TEXT NOT NULL DEFAULT '[]',
    data_source TEXT NOT NULL,
    source_url TEXT,
    external_source_id TEXT,
    verification_status TEXT NOT NULL DEFAULT 'unverified',
    live_status_supported BOOLEAN NOT NULL DEFAULT FALSE,
    reliability_score DOUBLE PRECISION NOT NULL DEFAULT 0.70,
    last_verified_at TIMESTAMPTZ,
    last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (data_source, external_source_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_stations_city ON charging_stations(city)`,
  `CREATE INDEX IF NOT EXISTS idx_stations_coords ON charging_stations(latitude, longitude)`,
  `CREATE TABLE IF NOT EXISTS charging_connectors (
    id TEXT PRIMARY KEY,
    station_id TEXT NOT NULL REFERENCES charging_stations(id) ON DELETE CASCADE,
    evse_uid TEXT,
    connector_type TEXT NOT NULL,
    current_type TEXT NOT NULL,
    max_power_kw DOUBLE PRECISION NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'UNKNOWN',
    status_source TEXT NOT NULL DEFAULT 'unavailable',
    last_status_at TIMESTAMPTZ
  )`,
  `CREATE INDEX IF NOT EXISTS idx_connectors_station ON charging_connectors(station_id)`,
  `CREATE TABLE IF NOT EXISTS pricing_tariffs (
    id TEXT PRIMARY KEY,
    station_id TEXT NOT NULL REFERENCES charging_stations(id) ON DELETE CASCADE,
    connector_id TEXT REFERENCES charging_connectors(id) ON DELETE SET NULL,
    currency TEXT NOT NULL DEFAULT 'PKR',
    price_per_kwh DOUBLE PRECISION,
    session_fee_pkr DOUBLE PRECISION DEFAULT 0,
    idle_fee_per_min_pkr DOUBLE PRECISION DEFAULT 0,
    pricing_notes TEXT,
    source TEXT NOT NULL,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS availability_updates (
    id TEXT PRIMARY KEY,
    connector_id TEXT NOT NULL REFERENCES charging_connectors(id) ON DELETE CASCADE,
    previous_status TEXT NOT NULL,
    new_status TEXT NOT NULL,
    source TEXT NOT NULL,
    raw_payload TEXT,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS charging_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
    station_id TEXT NOT NULL REFERENCES charging_stations(id) ON DELETE CASCADE,
    connector_id TEXT REFERENCES charging_connectors(id) ON DELETE SET NULL,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    energy_kwh DOUBLE PRECISION,
    start_soc_pct INTEGER,
    end_soc_pct INTEGER,
    total_cost_pkr DOUBLE PRECISION,
    source TEXT NOT NULL DEFAULT 'manual'
  )`,
  `CREATE TABLE IF NOT EXISTS user_reports (
    id TEXT PRIMARY KEY,
    station_id TEXT NOT NULL REFERENCES charging_stations(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    reporter_email TEXT,
    report_type TEXT NOT NULL,
    description TEXT NOT NULL,
    reported_status TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS saved_stations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    station_id TEXT NOT NULL REFERENCES charging_stations(id) ON DELETE CASCADE,
    label TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, station_id)
  )`,
  `CREATE TABLE IF NOT EXISTS ingestion_runs (
    id TEXT PRIMARY KEY,
    adapter_name TEXT NOT NULL,
    status TEXT NOT NULL,
    fetched_count INTEGER NOT NULL DEFAULT 0,
    upserted_count INTEGER NOT NULL DEFAULT 0,
    deduped_count INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS community_posts (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    author_name TEXT NOT NULL,
    category TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT 'Pakistan',
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    poll_options TEXT,
    likes_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
];

async function initializeSchema(client: DbClient): Promise<void> {
  for (const stmt of DDL_STATEMENTS) {
    await client.query(stmt);
  }
  await seedInitialData(client);
}

async function seedInitialData(client: DbClient): Promise<void> {
  // 1. Seed operators
  const operatorIdBySlug = new Map<string, string>();
  for (const op of SEED_OPERATORS) {
    const id = `op-${op.slug}`;
    operatorIdBySlug.set(op.slug, id);
    await client.query(
      `INSERT INTO operators (id, name, slug, website, support_phone, integration_type, is_verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (slug) DO NOTHING`,
      [id, op.name, op.slug, op.website ?? null, op.supportPhone ?? null, op.integrationType, op.isVerified]
    );
  }

  // 2. Seed demo driver, operator, and admin accounts for local university testing
  const demoUsers = [
    {
      id: "user-demo-driver",
      email: "driver@evcharge.pk",
      fullName: "Ali Hassan (Demo Driver)",
      role: "driver",
      operatorId: null,
      passwordHash: hashPassword("Driver@123"),
    },
    {
      id: "user-demo-operator",
      email: "operator@evcharge.pk",
      fullName: "Hubco Green Operator",
      role: "operator",
      operatorId: "op-hubco-green-pso",
      passwordHash: hashPassword("Operator@123"),
    },
    {
      id: "user-demo-admin",
      email: "admin@evcharge.pk",
      fullName: "Platform Administrator",
      role: "admin",
      operatorId: null,
      passwordHash: hashPassword("Admin@123"),
    },
  ];
  for (const u of demoUsers) {
    await client.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, operator_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (email) DO NOTHING`,
      [u.id, u.email, u.passwordHash, u.fullName, u.role, u.operatorId]
    );
  }

  // 3. Seed Pakistani EV catalog
  for (const v of PAKISTAN_EV_CATALOG) {
    await client.query(
      `INSERT INTO vehicles (
        id, user_id, is_catalog, make, model, variant, year,
        battery_capacity_kwh, supported_connectors, max_ac_kw, max_dc_kw,
        current_soc_pct, target_soc_pct, is_default, notes
      ) VALUES ($1, NULL, TRUE, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, FALSE, $12)
      ON CONFLICT (id) DO NOTHING`,
      [
        v.id,
        v.make,
        v.model,
        v.variant ?? null,
        v.year ?? null,
        v.batteryCapacityKwh,
        JSON.stringify(v.supportedConnectors),
        v.maxAcKw,
        v.maxDcKw,
        v.currentSocPct,
        v.targetSocPct,
        v.notes ?? null,
      ]
    );
  }

  // 4. Seed verified real-world Pakistani stations only if table is currently empty
  const countRes = await client.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM charging_stations`
  );
  const existingCount = Number(countRes.rows[0]?.cnt ?? "0");
  if (existingCount === 0) {
    const nowIso = new Date().toISOString();
    for (const s of VERIFIED_PAKISTAN_STATIONS) {
      const stationId = `st-${s.externalSourceId}`;
      const operatorId = operatorIdBySlug.get(s.operatorSlug) ?? null;
      await client.query(
        `INSERT INTO charging_stations (
          id, operator_id, name, address, city, province, latitude, longitude,
          opening_hours, is_24_7, contact_phone, amenities, data_source, source_url,
          external_source_id, verification_status, live_status_supported,
          reliability_score, last_verified_at, last_synced_at, is_active
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11, $12, $13, $14,
          $15, $16, $17,
          $18, $19, $20, TRUE
        ) ON CONFLICT (data_source, external_source_id) DO NOTHING`,
        [
          stationId,
          operatorId,
          s.name,
          s.address,
          s.city,
          s.province,
          s.latitude,
          s.longitude,
          JSON.stringify({ summary: s.openingHoursSummary }),
          s.is247,
          s.contactPhone ?? null,
          JSON.stringify(s.amenities),
          s.dataSource,
          s.sourceUrl,
          s.externalSourceId,
          s.verificationStatus,
          s.liveStatusSupported,
          s.reliabilityScore,
          s.verificationStatus === "verified" ? nowIso : null,
          nowIso,
        ]
      );

      for (let i = 0; i < s.connectors.length; i++) {
        const c = s.connectors[i];
        await client.query(
          `INSERT INTO charging_connectors (
            id, station_id, evse_uid, connector_type, current_type, max_power_kw,
            quantity, status, status_source, last_status_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'UNKNOWN', 'unavailable', NULL)
          ON CONFLICT (id) DO NOTHING`,
          [
            `${stationId}-conn-${i + 1}`,
            stationId,
            `${s.externalSourceId}-evse-${i + 1}`,
            c.connectorType,
            c.currentType,
            c.maxPowerKw,
            c.quantity,
          ]
        );
      }
    }
  }

  // 5. Seed starter EV community threads & poll if empty
  const commCount = await client.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM community_posts`
  );
  if (Number(commCount.rows[0]?.cnt ?? "0") === 0) {
    const starterPosts = [
      {
        id: "post-m2-corridor-guide",
        authorName: "Community Guide (Example)",
        category: "trip_report",
        city: "Lahore → Islamabad",
        title: "M-2 Motorway EV Corridor Tips (Bhera & Kallar Kahar)",
        body: "For Lahore to Islamabad (~375 km via M-2), most 50–65 kWh EVs only need one fast top-up at Bhera or Kallar Kahar Service Area. Always keep a 10–15% buffer in winter temperatures.",
        pollOptions: null,
        likes: 18,
      },
      {
        id: "post-pk-ev-poll-1",
        authorName: "EV Drivers Club PK",
        category: "poll",
        city: "Pakistan",
        title: "Which EV platform works best for Pakistani highway driving?",
        body: "Vote based on CCS2 fast-charging compatibility, ground clearance, and after-sales support.",
        pollOptions: JSON.stringify([
          { id: "opt-1", label: "BYD Atto 3 / Seal (CCS2)", votes: 42 },
          { id: "opt-2", label: "Deepal S07 / L07 (CCS2)", votes: 27 },
          { id: "opt-3", label: "MG ZS EV / MG4 (CCS2)", votes: 21 },
          { id: "opt-4", label: "Honri Ve 2.0/3.0 (City AC)", votes: 14 },
        ]),
        likes: 24,
      },
      {
        id: "post-home-wallbox-qa",
        authorName: "Islamabad EV Owner",
        category: "question",
        city: "Islamabad",
        title: "7 kW vs 11 kW home wallbox on 3-phase WAPDA / IESCO meter?",
        body: "Sharing experience: a 7 kW Type 2 wallbox easily charges an Atto 3 or MG ZS EV overnight (20–90% in ~6 hours) without overloading domestic sanctioned loads.",
        pollOptions: null,
        likes: 11,
      },
    ];
    for (const p of starterPosts) {
      await client.query(
        `INSERT INTO community_posts (id, author_name, category, city, title, body, poll_options, likes_count)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (id) DO NOTHING`,
        [p.id, p.authorName, p.category, p.city, p.title, p.body, p.pollOptions, p.likes]
      );
    }
  }
}

async function createDbClient(): Promise<DbClient> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const pool = new Pool({ connectionString: databaseUrl });
    const client: DbClient = {
      mode: "pg_pool",
      async query<T = Record<string, unknown>>(sql: string, params?: unknown[]) {
        const res = await pool.query(sql, params);
        return { rows: res.rows as T[] };
      },
    };
    await initializeSchema(client);
    return client;
  }

  const isMemory =
    process.env.PG_IN_MEMORY === "true" || process.env.NODE_ENV === "test";
  let pg: PGlite;
  let mode: DbClient["mode"];
  if (isMemory) {
    pg = new PGlite("memory://");
    mode = "pglite_memory";
  } else if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) {
    try {
      const tmpDir = "/tmp/evpk-pg";
      fs.mkdirSync(tmpDir, { recursive: true });
      pg = new PGlite(tmpDir);
      mode = "pglite_disk";
    } catch {
      pg = new PGlite("memory://");
      mode = "pglite_memory";
    }
  } else {
    try {
      const dataDir = path.join(process.cwd(), ".data", "pg");
      fs.mkdirSync(dataDir, { recursive: true });
      pg = new PGlite(dataDir);
      mode = "pglite_disk";
    } catch {
      pg = new PGlite("memory://");
      mode = "pglite_memory";
    }
  }
  await pg.waitReady;

  const client: DbClient = {
    mode,
    async query<T = Record<string, unknown>>(sql: string, params?: unknown[]) {
      const res = await pg.query(sql, params);
      return { rows: res.rows as T[] };
    },
  };
  await initializeSchema(client);
  return client;
}

export function getDb(): Promise<DbClient> {
  if (!cachedClient) {
    cachedClient = createDbClient().catch((err) => {
      cachedClient = null;
      throw err;
    });
  }
  return cachedClient;
}

export function resetDbForTests(): void {
  cachedClient = null;
}
