import crypto from "node:crypto";
import { getDb } from "@/lib/db";
import { cacheDeletePrefix } from "@/lib/cache";
import { haversineKm, tokenJaccardSimilarity } from "@/lib/geo";
import { ChargingDataAdapter, NormalizedStationInput } from "@/lib/adapters/types";
import { OsmOverpassAdapter } from "@/lib/adapters/osm-overpass";
import { OpenChargeMapAdapter } from "@/lib/adapters/open-charge-map";
import { GooglePlacesEvAdapter } from "@/lib/adapters/google-places";
import { Ocpi221Adapter } from "@/lib/adapters/ocpi";

export interface IngestionSummary {
  adapterName: string;
  status: "success" | "partial" | "skipped" | "failed";
  fetchedCount: number;
  upsertedCount: number;
  dedupedCount: number;
  warnings: string[];
  skippedReason?: string;
}

const ADAPTER_REGISTRY: Record<string, () => ChargingDataAdapter> = {
  osm_overpass: () => new OsmOverpassAdapter(),
  open_charge_map: () => new OpenChargeMapAdapter(),
  google_places: () => new GooglePlacesEvAdapter(),
  ocpi: () => new Ocpi221Adapter(),
};

async function upsertNormalizedStation(
  station: NormalizedStationInput
): Promise<{ action: "upserted" | "deduped" }> {
  const db = await getDb();
  const nowIso = new Date().toISOString();

  // Check if same external source already exists
  const existingExact = await db.query<{ id: string }>(
    `SELECT id FROM charging_stations WHERE data_source = $1 AND external_source_id = $2`,
    [station.dataSource, station.externalSourceId]
  );

  let targetStationId = existingExact.rows[0]?.id;

  // Check nearby duplicates from other sources (within 200m and high name similarity)
  if (!targetStationId) {
    const nearby = await db.query<{ id: string; name: string; latitude: number; longitude: number }>(
      `SELECT id, name, latitude, longitude
       FROM charging_stations
       WHERE is_active = TRUE
         AND ABS(latitude - $1) < 0.005
         AND ABS(longitude - $2) < 0.005`,
      [station.latitude, station.longitude]
    );

    for (const candidate of nearby.rows) {
      const distKm = haversineKm(
        station.latitude,
        station.longitude,
        candidate.latitude,
        candidate.longitude
      );
      if (
        distKm <= 0.12 ||
        (distKm <= 0.35 && tokenJaccardSimilarity(station.name, candidate.name) >= 0.5)
      ) {
        // Update live status / sync timestamp if incoming feed has live data, otherwise count deduped
        if (station.liveStatusSupported) {
          targetStationId = candidate.id;
          break;
        }
        await db.query(
          `UPDATE charging_stations SET last_synced_at = $1 WHERE id = $2`,
          [nowIso, candidate.id]
        );
        return { action: "deduped" };
      }
    }
  }

  let operatorId: string | null = null;
  if (station.operatorSlug) {
    const opSlug = station.operatorSlug;
    const opRes = await db.query<{ id: string }>(
      `SELECT id FROM operators WHERE slug = $1`,
      [opSlug]
    );
    if (opRes.rows[0]) {
      operatorId = opRes.rows[0].id;
    } else if (station.operatorName) {
      operatorId = `op-${opSlug}`;
      await db.query(
        `INSERT INTO operators (id, name, slug, integration_type, is_verified)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (slug) DO NOTHING`,
        [
          operatorId,
          station.operatorName,
          opSlug,
          station.dataSource === "ocpi" ? "ocpi" : "open_data",
          station.dataSource === "ocpi",
        ]
      );
    }
  }

  if (!targetStationId) {
    targetStationId = `st-${station.dataSource}-${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO charging_stations (
        id, operator_id, name, address, city, province, latitude, longitude,
        opening_hours, is_24_7, contact_phone, amenities, data_source, source_url,
        external_source_id, verification_status, live_status_supported,
        reliability_score, last_verified_at, last_synced_at, is_active
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14,
        $15, $16, $17, $18, $19, $20, TRUE
      )`,
      [
        targetStationId,
        operatorId,
        station.name,
        station.address,
        station.city,
        station.province,
        station.latitude,
        station.longitude,
        JSON.stringify({ summary: station.openingHoursSummary }),
        station.is247,
        station.contactPhone ?? null,
        JSON.stringify(station.amenities),
        station.dataSource,
        station.sourceUrl ?? null,
        station.externalSourceId,
        station.verificationStatus,
        station.liveStatusSupported,
        station.liveStatusSupported ? 0.92 : 0.72,
        station.verificationStatus === "verified" ? nowIso : null,
        nowIso,
      ]
    );
  } else {
    await db.query(
      `UPDATE charging_stations
       SET last_synced_at = $1,
           live_status_supported = live_status_supported OR $2,
           updated_at = $1
       WHERE id = $3`,
      [nowIso, station.liveStatusSupported, targetStationId]
    );
  }

  for (const conn of station.connectors) {
    const existingConn = await db.query<{ id: string; status: string }>(
      `SELECT id, status FROM charging_connectors WHERE station_id = $1 AND evse_uid = $2`,
      [targetStationId, conn.evseUid]
    );
    if (existingConn.rows[0]) {
      const prev = existingConn.rows[0];
      if (conn.statusSource !== "unavailable" || prev.status === "UNKNOWN") {
        await db.query(
          `UPDATE charging_connectors
           SET status = $1, status_source = $2, last_status_at = $3, max_power_kw = $4
           WHERE id = $5`,
          [
            conn.status,
            conn.statusSource,
            conn.lastStatusAt ?? null,
            conn.maxPowerKw,
            prev.id,
          ]
        );
        if (prev.status !== conn.status) {
          await db.query(
            `INSERT INTO availability_updates (id, connector_id, previous_status, new_status, source)
             VALUES ($1, $2, $3, $4, $5)`,
            [
              `upd-${crypto.randomUUID()}`,
              prev.id,
              prev.status,
              conn.status,
              conn.statusSource,
            ]
          );
        }
      }
    } else {
      await db.query(
        `INSERT INTO charging_connectors (
          id, station_id, evse_uid, connector_type, current_type,
          max_power_kw, quantity, status, status_source, last_status_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          `${targetStationId}-${conn.evseUid}`,
          targetStationId,
          conn.evseUid,
          conn.connectorType,
          conn.currentType,
          conn.maxPowerKw,
          conn.quantity,
          conn.status,
          conn.statusSource,
          conn.lastStatusAt ?? null,
        ]
      );
    }
  }

  return { action: "upserted" };
}

export async function runIngestionAdapters(
  adapterNames?: string[]
): Promise<IngestionSummary[]> {
  const db = await getDb();
  const targets =
    adapterNames && adapterNames.length > 0
      ? adapterNames.filter((n) => n in ADAPTER_REGISTRY)
      : Object.keys(ADAPTER_REGISTRY);

  const summaries: IngestionSummary[] = [];

  for (const name of targets) {
    const runId = `run-${crypto.randomUUID()}`;
    const startedAt = new Date().toISOString();
    await db.query(
      `INSERT INTO ingestion_runs (id, adapter_name, status, started_at) VALUES ($1, $2, 'running', $3)`,
      [runId, name, startedAt]
    );

    try {
      const adapter = ADAPTER_REGISTRY[name]();
      const result = await adapter.fetchPakistanStations();
      let upserted = 0;
      let deduped = 0;

      for (const st of result.stations) {
        const res = await upsertNormalizedStation(st);
        if (res.action === "upserted") upserted++;
        else deduped++;
      }

      const status: IngestionSummary["status"] = result.skippedReason
        ? "skipped"
        : result.warnings.length > 0 && result.stations.length === 0
          ? "failed"
          : result.warnings.length > 0
            ? "partial"
            : "success";

      await db.query(
        `UPDATE ingestion_runs
         SET status = $1, fetched_count = $2, upserted_count = $3, deduped_count = $4,
             error_message = $5, finished_at = NOW()
         WHERE id = $6`,
        [
          status === "skipped" ? "success" : status,
          result.stations.length,
          upserted,
          deduped,
          result.skippedReason ?? (result.warnings.join(" | ") || null),
          runId,
        ]
      );

      summaries.push({
        adapterName: name,
        status,
        fetchedCount: result.stations.length,
        upsertedCount: upserted,
        dedupedCount: deduped,
        warnings: result.warnings,
        skippedReason: result.skippedReason,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Adapter execution error";
      await db.query(
        `UPDATE ingestion_runs SET status = 'failed', error_message = $1, finished_at = NOW() WHERE id = $2`,
        [message, runId]
      );
      summaries.push({
        adapterName: name,
        status: "failed",
        fetchedCount: 0,
        upsertedCount: 0,
        dedupedCount: 0,
        warnings: [message],
      });
    }
  }

  await cacheDeletePrefix("stations:");
  return summaries;
}
