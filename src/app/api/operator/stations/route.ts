import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { createManualStation, listStations } from "@/lib/stations-repo";

const ConnectorStatusUpdateSchema = z.object({
  action: z.literal("update_connector"),
  connectorId: z.string().min(1),
  status: z.enum(["AVAILABLE", "OCCUPIED", "CHARGING", "OUT_OF_SERVICE", "UNKNOWN"]),
});

const TariffUpdateSchema = z.object({
  action: z.literal("update_tariff"),
  stationId: z.string().min(1),
  pricePerKwh: z.number().positive().max(1000),
  sessionFeePkr: z.number().min(0).max(5000).optional().default(0),
  pricingNotes: z.string().max(200).optional(),
});

const CreateOperatorStationSchema = z.object({
  action: z.literal("create_station"),
  name: z.string().min(3).max(120),
  address: z.string().min(5).max(200),
  city: z.string().min(2).max(60),
  province: z.string().min(2).max(60),
  latitude: z.number().min(23).max(38),
  longitude: z.number().min(60).max(78),
  openingHoursSummary: z.string().max(120).optional(),
  is247: z.boolean().optional().default(false),
  contactPhone: z.string().max(40).optional().nullable(),
  connectors: z
    .array(
      z.object({
        connectorType: z.enum([
          "CCS2",
          "TYPE_2",
          "CHADEMO",
          "GBT_DC",
          "GBT_AC",
          "CCS1",
          "TYPE_1",
        ]),
        currentType: z.enum(["AC", "DC"]),
        maxPowerKw: z.number().positive().max(500),
        quantity: z.number().int().min(1).max(20).default(1),
      })
    )
    .min(1),
  pricePerKwh: z.number().positive().max(1000).optional().nullable(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "operator" && user.role !== "admin")) {
    return NextResponse.json({ error: "Operator or admin sign-in required" }, { status: 403 });
  }

  const all = await listStations({ includeInactive: true });
  const stations =
    user.role === "admin"
      ? all
      : all.filter((s) => s.operatorId === user.operatorId);

  return NextResponse.json({ stations, operatorId: user.operatorId });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "operator" && user.role !== "admin")) {
    return NextResponse.json({ error: "Operator or admin sign-in required" }, { status: 403 });
  }

  const body = await request.json();

  if (body.action === "update_connector") {
    const parsed = ConnectorStatusUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid connector update" }, { status: 400 });
    }
    const db = await getDb();
    const existing = await db.query<{
      id: string;
      station_id: string;
      status: string;
      operator_id: string | null;
    }>(
      `SELECT cc.id, cc.station_id, cc.status, s.operator_id
       FROM charging_connectors cc
       JOIN charging_stations s ON s.id = cc.station_id
       WHERE cc.id = $1`,
      [parsed.data.connectorId]
    );
    const conn = existing.rows[0];
    if (!conn) return NextResponse.json({ error: "Connector not found" }, { status: 404 });
    if (user.role === "operator" && conn.operator_id !== user.operatorId) {
      return NextResponse.json({ error: "Cannot edit another operator's station" }, { status: 403 });
    }

    const nowIso = new Date().toISOString();
    const statusSource =
      parsed.data.status === "UNKNOWN" ? "unavailable" : "operator_manual";

    await db.query(
      `UPDATE charging_connectors SET status = $1, status_source = $2, last_status_at = $3 WHERE id = $4`,
      [parsed.data.status, statusSource, parsed.data.status === "UNKNOWN" ? null : nowIso, conn.id]
    );
    await db.query(
      `UPDATE charging_stations SET live_status_supported = $1, last_synced_at = $2 WHERE id = $3`,
      [parsed.data.status !== "UNKNOWN", nowIso, conn.station_id]
    );
    await db.query(
      `INSERT INTO availability_updates (id, connector_id, previous_status, new_status, source)
       VALUES ($1, $2, $3, $4, $5)`,
      [`upd-${crypto.randomUUID()}`, conn.id, conn.status, parsed.data.status, statusSource]
    );
    return NextResponse.json({ ok: true });
  }

  if (body.action === "update_tariff") {
    const parsed = TariffUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid tariff payload" }, { status: 400 });
    }
    const db = await getDb();
    const st = await db.query<{ operator_id: string | null }>(
      `SELECT operator_id FROM charging_stations WHERE id = $1`,
      [parsed.data.stationId]
    );
    if (!st.rows[0]) return NextResponse.json({ error: "Station not found" }, { status: 404 });
    if (user.role === "operator" && st.rows[0].operator_id !== user.operatorId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const nowIso = new Date().toISOString();
    await db.query(`DELETE FROM pricing_tariffs WHERE station_id = $1`, [parsed.data.stationId]);
    await db.query(
      `INSERT INTO pricing_tariffs (
        id, station_id, currency, price_per_kwh, session_fee_pkr, pricing_notes, source, is_verified, verified_at
      ) VALUES ($1, $2, 'PKR', $3, $4, $5, 'operator_portal', TRUE, $6)`,
      [
        `price-${crypto.randomUUID()}`,
        parsed.data.stationId,
        parsed.data.pricePerKwh,
        parsed.data.sessionFeePkr,
        parsed.data.pricingNotes ?? "Verified by station operator",
        nowIso,
      ]
    );
    return NextResponse.json({ ok: true });
  }

  const parsedCreate = CreateOperatorStationSchema.safeParse(body);
  if (!parsedCreate.success) {
    return NextResponse.json(
      { error: "Invalid station payload", details: parsedCreate.error.flatten() },
      { status: 400 }
    );
  }
  const station = await createManualStation({
    ...parsedCreate.data,
    operatorId: user.operatorId ?? null,
    verificationStatus: "verified",
    dataSource: "operator_portal",
  });
  return NextResponse.json({ station }, { status: 201 });
}
