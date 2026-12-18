import crypto from "node:crypto";
import { getDb } from "@/lib/db";
import { haversineKm, tokenJaccardSimilarity } from "@/lib/geo";
import {
  ChargingStation,
  ConnectorInfo,
  ConnectorStatus,
  ConnectorType,
  CurrentType,
  OperatorInfo,
  PricingTariffInfo,
  StationDataSource,
  StatusSource,
  VerificationStatus,
} from "@/types/ev";

export interface StationQueryParams {
  lat?: number | null;
  lng?: number | null;
  radiusKm?: number | "all";
  city?: string;
  query?: string;
  connectors?: ConnectorType[];
  currentType?: "ALL" | CurrentType;
  minPowerKw?: number;
  maxPowerKw?: number;
  maxPricePkr?: number | null;
  availableOnly?: boolean;
  open247Only?: boolean;
  verifiedOnly?: boolean;
  includeInactive?: boolean;
}

interface RawStationRow {
  id: string;
  operator_id: string | null;
  name: string;
  address: string;
  city: string;
  province: string;
  latitude: number;
  longitude: number;
  opening_hours: string;
  is_24_7: boolean;
  contact_phone: string | null;
  amenities: string;
  data_source: StationDataSource;
  source_url: string | null;
  external_source_id: string | null;
  verification_status: VerificationStatus;
  live_status_supported: boolean;
  reliability_score: number;
  last_verified_at: string | null;
  last_synced_at: string;
  is_active: boolean;
  op_name: string | null;
  op_slug: string | null;
  op_website: string | null;
  op_support_phone: string | null;
  op_support_email: string | null;
  op_integration_type: OperatorInfo["integrationType"] | null;
  op_is_verified: boolean | null;
}

interface RawConnectorRow {
  id: string;
  station_id: string;
  evse_uid: string | null;
  connector_type: ConnectorType;
  current_type: CurrentType;
  max_power_kw: number;
  quantity: number;
  status: ConnectorStatus;
  status_source: StatusSource;
  last_status_at: string | null;
}

interface RawPricingRow {
  id: string;
  station_id: string;
  connector_id: string | null;
  currency: string;
  price_per_kwh: number | null;
  session_fee_pkr: number | null;
  idle_fee_per_min_pkr: number | null;
  pricing_notes: string | null;
  source: string;
  is_verified: boolean;
  verified_at: string | null;
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function listStations(
  params: StationQueryParams = {}
): Promise<ChargingStation[]> {
  const db = await getDb();
  const whereClauses: string[] = [];
  const values: unknown[] = [];

  if (!params.includeInactive) {
    whereClauses.push("s.is_active = TRUE");
  }
  if (params.city && params.city !== "All Pakistan") {
    values.push(params.city);
    whereClauses.push(`LOWER(s.city) = LOWER($${values.length})`);
  }
  if (params.open247Only) {
    whereClauses.push("s.is_24_7 = TRUE");
  }
  if (params.verifiedOnly) {
    whereClauses.push("s.verification_status = 'verified'");
  }
  if (params.query && params.query.trim()) {
    values.push(`%${params.query.trim()}%`);
    const p = `$${values.length}`;
    whereClauses.push(
      `(s.name ILIKE ${p} OR s.address ILIKE ${p} OR s.city ILIKE ${p} OR COALESCE(o.name, '') ILIKE ${p})`
    );
  }

  const whereSql =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const stationsRes = await db.query<RawStationRow>(
    `SELECT s.*,
            o.name AS op_name, o.slug AS op_slug, o.website AS op_website,
            o.support_phone AS op_support_phone, o.support_email AS op_support_email,
            o.integration_type AS op_integration_type, o.is_verified AS op_is_verified
     FROM charging_stations s
     LEFT JOIN operators o ON o.id = s.operator_id
     ${whereSql}
     ORDER BY s.verification_status = 'verified' DESC, s.reliability_score DESC, s.name ASC`,
    values
  );

  if (stationsRes.rows.length === 0) return [];

  const stationIds = stationsRes.rows.map((r) => r.id);
  const connRes = await db.query<RawConnectorRow>(
    `SELECT * FROM charging_connectors WHERE station_id = ANY($1::text[]) ORDER BY max_power_kw DESC`,
    [stationIds]
  );
  const priceRes = await db.query<RawPricingRow>(
    `SELECT * FROM pricing_tariffs WHERE station_id = ANY($1::text[]) ORDER BY is_verified DESC, created_at DESC`,
    [stationIds]
  );
  const reportsRes = await db.query<{ station_id: string; cnt: string }>(
    `SELECT station_id, COUNT(*)::text AS cnt
     FROM user_reports
     WHERE station_id = ANY($1::text[]) AND status IN ('open', 'reviewing')
     GROUP BY station_id`,
    [stationIds]
  );

  const connMap = new Map<string, ConnectorInfo[]>();
  for (const c of connRes.rows) {
    const arr = connMap.get(c.station_id) ?? [];
    arr.push({
      id: c.id,
      stationId: c.station_id,
      evseUid: c.evse_uid,
      connectorType: c.connector_type,
      currentType: c.current_type,
      maxPowerKw: Number(c.max_power_kw),
      quantity: Number(c.quantity),
      status: c.status,
      statusSource: c.status_source,
      lastStatusAt: c.last_status_at ? new Date(c.last_status_at).toISOString() : null,
    });
    connMap.set(c.station_id, arr);
  }

  const priceMap = new Map<string, PricingTariffInfo[]>();
  for (const p of priceRes.rows) {
    const arr = priceMap.get(p.station_id) ?? [];
    arr.push({
      id: p.id,
      stationId: p.station_id,
      connectorId: p.connector_id,
      currency: p.currency,
      pricePerKwh: p.price_per_kwh != null ? Number(p.price_per_kwh) : null,
      sessionFeePkr: p.session_fee_pkr != null ? Number(p.session_fee_pkr) : null,
      idleFeePerMinPkr: p.idle_fee_per_min_pkr != null ? Number(p.idle_fee_per_min_pkr) : null,
      pricingNotes: p.pricing_notes,
      source: p.source,
      isVerified: Boolean(p.is_verified),
      verifiedAt: p.verified_at ? new Date(p.verified_at).toISOString() : null,
    });
    priceMap.set(p.station_id, arr);
  }

  const reportCountMap = new Map<string, number>();
  for (const r of reportsRes.rows) {
    reportCountMap.set(r.station_id, Number(r.cnt));
  }

  let stations: ChargingStation[] = stationsRes.rows.map((row) => {
    const distanceKm =
      typeof params.lat === "number" && typeof params.lng === "number"
        ? Number(haversineKm(params.lat, params.lng, row.latitude, row.longitude).toFixed(2))
        : null;

    const operator: OperatorInfo | null = row.operator_id && row.op_name
      ? {
          id: row.operator_id,
          name: row.op_name,
          slug: row.op_slug ?? row.operator_id,
          website: row.op_website,
          supportPhone: row.op_support_phone,
          supportEmail: row.op_support_email,
          integrationType: row.op_integration_type ?? "manual",
          isVerified: Boolean(row.op_is_verified),
        }
      : null;

    return {
      id: row.id,
      operatorId: row.operator_id,
      operator,
      name: row.name,
      address: row.address,
      city: row.city,
      province: row.province,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      openingHours: safeJsonParse(row.opening_hours, { summary: "Hours unverified" }),
      is247: Boolean(row.is_24_7),
      contactPhone: row.contact_phone,
      amenities: safeJsonParse<string[]>(row.amenities, []),
      dataSource: row.data_source,
      sourceUrl: row.source_url,
      externalSourceId: row.external_source_id,
      verificationStatus: row.verification_status,
      liveStatusSupported: Boolean(row.live_status_supported),
      reliabilityScore: Number(row.reliability_score),
      lastVerifiedAt: row.last_verified_at
        ? new Date(row.last_verified_at).toISOString()
        : null,
      lastSyncedAt: new Date(row.last_synced_at).toISOString(),
      isActive: Boolean(row.is_active),
      connectors: connMap.get(row.id) ?? [],
      pricing: priceMap.get(row.id) ?? [],
      distanceKm,
      openReportsCount: reportCountMap.get(row.id) ?? 0,
    };
  });

  // Radius filter
  if (
    typeof params.lat === "number" &&
    typeof params.lng === "number" &&
    params.radiusKm &&
    params.radiusKm !== "all"
  ) {
    const maxR = Number(params.radiusKm);
    stations = stations.filter((s) => (s.distanceKm ?? Infinity) <= maxR);
  }

  // Connector / power / availability / price filters
  if (params.connectors && params.connectors.length > 0) {
    stations = stations.filter((s) =>
      s.connectors.some((c) => params.connectors!.includes(c.connectorType))
    );
  }
  if (params.currentType && params.currentType !== "ALL") {
    stations = stations.filter((s) =>
      s.connectors.some((c) => c.currentType === params.currentType)
    );
  }
  if (typeof params.minPowerKw === "number" && params.minPowerKw > 0) {
    stations = stations.filter((s) =>
      s.connectors.some((c) => c.maxPowerKw >= params.minPowerKw!)
    );
  }
  if (typeof params.maxPowerKw === "number" && params.maxPowerKw < 400) {
    stations = stations.filter((s) =>
      s.connectors.some((c) => c.maxPowerKw <= params.maxPowerKw!)
    );
  }
  if (params.availableOnly) {
    stations = stations.filter((s) =>
      s.connectors.some((c) => c.status === "AVAILABLE")
    );
  }
  if (typeof params.maxPricePkr === "number" && params.maxPricePkr > 0) {
    stations = stations.filter((s) => {
      const verifiedTariff = s.pricing?.find(
        (p) => p.isVerified && p.pricePerKwh !== null
      );
      return verifiedTariff && verifiedTariff.pricePerKwh! <= params.maxPricePkr!;
    });
  }

  if (typeof params.lat === "number" && typeof params.lng === "number") {
    stations.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }

  return stations;
}

export async function getStationById(id: string): Promise<ChargingStation | null> {
  const stations = await listStations({ includeInactive: true });
  return stations.find((s) => s.id === id) ?? null;
}

export interface DuplicateCandidate {
  primaryId: string;
  primaryName: string;
  primaryCity: string;
  primarySource: StationDataSource;
  duplicateId: string;
  duplicateName: string;
  duplicateCity: string;
  duplicateSource: StationDataSource;
  distanceMeters: number;
  nameSimilarity: number;
  reason: string;
}

export async function findDuplicateCandidates(): Promise<DuplicateCandidate[]> {
  const stations = await listStations({ includeInactive: false });
  const candidates: DuplicateCandidate[] = [];

  for (let i = 0; i < stations.length; i++) {
    for (let j = i + 1; j < stations.length; j++) {
      const a = stations[i];
      const b = stations[j];
      const distKm = haversineKm(a.latitude, a.longitude, b.latitude, b.longitude);
      if (distKm > 1.0) continue;
      const distMeters = Math.round(distKm * 1000);
      const sim = Number(tokenJaccardSimilarity(a.name, b.name).toFixed(2));
      if (distMeters <= 250 || (distMeters <= 1000 && sim >= 0.45)) {
        const aScore =
          (a.verificationStatus === "verified" ? 2 : 0) +
          (a.liveStatusSupported ? 2 : 0);
        const bScore =
          (b.verificationStatus === "verified" ? 2 : 0) +
          (b.liveStatusSupported ? 2 : 0);
        const primary = aScore >= bScore ? a : b;
        const dup = primary.id === a.id ? b : a;
        candidates.push({
          primaryId: primary.id,
          primaryName: primary.name,
          primaryCity: primary.city,
          primarySource: primary.dataSource,
          duplicateId: dup.id,
          duplicateName: dup.name,
          duplicateCity: dup.city,
          duplicateSource: dup.dataSource,
          distanceMeters: distMeters,
          nameSimilarity: sim,
          reason:
            distMeters <= 250
              ? `Close proximity (${distMeters} m apart)`
              : `Proximity (${distMeters} m) + name similarity (${Math.round(sim * 100)}%)`,
        });
      }
    }
  }
  return candidates;
}

export async function mergeDuplicateStations(
  primaryId: string,
  duplicateId: string
): Promise<void> {
  if (primaryId === duplicateId) {
    throw new Error("Primary and duplicate station IDs must differ");
  }
  const db = await getDb();
  await db.query(
    `UPDATE charging_connectors SET station_id = $1 WHERE station_id = $2`,
    [primaryId, duplicateId]
  );
  await db.query(
    `UPDATE pricing_tariffs SET station_id = $1 WHERE station_id = $2`,
    [primaryId, duplicateId]
  );
  await db.query(
    `UPDATE user_reports SET station_id = $1 WHERE station_id = $2`,
    [primaryId, duplicateId]
  );
  await db.query(
    `DELETE FROM saved_stations WHERE station_id = $1 AND user_id IN (
       SELECT user_id FROM saved_stations WHERE station_id = $2
     )`,
    [duplicateId, primaryId]
  );
  await db.query(
    `UPDATE saved_stations SET station_id = $1 WHERE station_id = $2`,
    [primaryId, duplicateId]
  );
  await db.query(
    `UPDATE charging_stations SET is_active = FALSE, updated_at = NOW() WHERE id = $1`,
    [duplicateId]
  );
}

export async function createManualStation(input: {
  name: string;
  address: string;
  city: string;
  province: string;
  latitude: number;
  longitude: number;
  operatorId?: string | null;
  openingHoursSummary?: string;
  is247?: boolean;
  contactPhone?: string | null;
  amenities?: string[];
  verificationStatus?: VerificationStatus;
  dataSource?: StationDataSource;
  sourceUrl?: string | null;
  connectors: Array<{
    connectorType: ConnectorType;
    currentType: CurrentType;
    maxPowerKw: number;
    quantity: number;
    status?: ConnectorStatus;
  }>;
  pricePerKwh?: number | null;
}): Promise<ChargingStation> {
  const db = await getDb();
  const id = `st-${crypto.randomUUID()}`;
  const extId = `manual-${id}`;
  const nowIso = new Date().toISOString();
  const verificationStatus = input.verificationStatus ?? "unverified";
  const dataSource = input.dataSource ?? "operator_portal";

  await db.query(
    `INSERT INTO charging_stations (
      id, operator_id, name, address, city, province, latitude, longitude,
      opening_hours, is_24_7, contact_phone, amenities, data_source, source_url,
      external_source_id, verification_status, live_status_supported,
      reliability_score, last_verified_at, last_synced_at, is_active
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8,
      $9, $10, $11, $12, $13, $14,
      $15, $16, FALSE, 0.80, $17, $18, TRUE
    )`,
    [
      id,
      input.operatorId ?? null,
      input.name,
      input.address,
      input.city,
      input.province,
      input.latitude,
      input.longitude,
      JSON.stringify({ summary: input.openingHoursSummary || "Hours unverified" }),
      Boolean(input.is247),
      input.contactPhone ?? null,
      JSON.stringify(input.amenities ?? []),
      dataSource,
      input.sourceUrl ?? null,
      extId,
      verificationStatus,
      verificationStatus === "verified" ? nowIso : null,
      nowIso,
    ]
  );

  for (let i = 0; i < input.connectors.length; i++) {
    const c = input.connectors[i];
    const hasManualStatus = c.status && c.status !== "UNKNOWN";
    await db.query(
      `INSERT INTO charging_connectors (
        id, station_id, evse_uid, connector_type, current_type, max_power_kw,
        quantity, status, status_source, last_status_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        `${id}-conn-${i + 1}`,
        id,
        `${extId}-evse-${i + 1}`,
        c.connectorType,
        c.currentType,
        c.maxPowerKw,
        c.quantity || 1,
        c.status ?? "UNKNOWN",
        hasManualStatus ? "operator_manual" : "unavailable",
        hasManualStatus ? nowIso : null,
      ]
    );
  }

  if (typeof input.pricePerKwh === "number" && input.pricePerKwh > 0) {
    await db.query(
      `INSERT INTO pricing_tariffs (
        id, station_id, currency, price_per_kwh, source, is_verified, verified_at
      ) VALUES ($1, $2, 'PKR', $3, $4, $5, $6)`,
      [
        `price-${crypto.randomUUID()}`,
        id,
        input.pricePerKwh,
        dataSource,
        verificationStatus === "verified",
        verificationStatus === "verified" ? nowIso : null,
      ]
    );
  }

  const created = await getStationById(id);
  if (!created) throw new Error("Failed to reload created station");
  return created;
}
