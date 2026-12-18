import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { ConnectorStatus } from "@/types/ev";

const OcppEventSchema = z.object({
  chargePointId: z.string().min(1),
  connectorId: z.number().int().min(1).default(1),
  evseUid: z.string().optional(),
  status: z.enum([
    "Available",
    "Preparing",
    "Charging",
    "SuspendedEVSE",
    "SuspendedEV",
    "Finishing",
    "Reserved",
    "Unavailable",
    "Faulted",
  ]),
  timestamp: z.string().optional(),
});

function mapOcppStatus(ocpp: z.infer<typeof OcppEventSchema>["status"]): ConnectorStatus {
  switch (ocpp) {
    case "Available":
      return "AVAILABLE";
    case "Charging":
    case "SuspendedEVSE":
    case "SuspendedEV":
    case "Finishing":
      return "CHARGING";
    case "Preparing":
    case "Reserved":
      return "OCCUPIED";
    case "Unavailable":
    case "Faulted":
      return "OUT_OF_SERVICE";
  }
}

/**
 * OCPP 1.6J / 2.0.1 StatusNotification bridge webhook for authorized Pakistani CPO backends.
 */
export async function POST(request: NextRequest) {
  const expectedSecret = process.env.OCPP_WEBHOOK_SECRET?.trim();
  if (expectedSecret) {
    const provided = request.headers.get("x-ocpp-secret");
    if (provided !== expectedSecret) {
      return NextResponse.json({ error: "Invalid OCPP webhook secret" }, { status: 401 });
    }
  }

  const body = await request.json();
  const parsed = OcppEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid OCPP StatusNotification payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = await getDb();
  const evseKey =
    parsed.data.evseUid ?? `${parsed.data.chargePointId}-${parsed.data.connectorId}`;
  const mappedStatus = mapOcppStatus(parsed.data.status);
  const nowIso = parsed.data.timestamp ?? new Date().toISOString();

  const connRes = await db.query<{ id: string; station_id: string; status: string }>(
    `SELECT id, station_id, status FROM charging_connectors WHERE evse_uid = $1 OR id = $1`,
    [evseKey]
  );

  if (connRes.rows.length === 0) {
    return NextResponse.json(
      { error: `No registered connector found for EVSE/ChargePoint '${evseKey}'` },
      { status: 404 }
    );
  }

  const conn = connRes.rows[0];
  await db.query(
    `UPDATE charging_connectors
     SET status = $1, status_source = 'live_ocpp', last_status_at = $2
     WHERE id = $3`,
    [mappedStatus, nowIso, conn.id]
  );
  await db.query(
    `UPDATE charging_stations
     SET live_status_supported = TRUE, last_synced_at = $1
     WHERE id = $2`,
    [nowIso, conn.station_id]
  );
  await db.query(
    `INSERT INTO availability_updates (id, connector_id, previous_status, new_status, source, raw_payload)
     VALUES ($1, $2, $3, $4, 'live_ocpp', $5)`,
    [
      `upd-${crypto.randomUUID()}`,
      conn.id,
      conn.status,
      mappedStatus,
      JSON.stringify(parsed.data),
    ]
  );

  return NextResponse.json({
    ok: true,
    connectorId: conn.id,
    status: mappedStatus,
    recordedAt: nowIso,
  });
}
