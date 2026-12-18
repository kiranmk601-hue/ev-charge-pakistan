import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listStations } from "@/lib/stations-repo";

const SaveSchema = z.object({
  stationId: z.string().min(1),
  label: z.string().max(60).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ authenticated: false, saved: [] });
  }
  const db = await getDb();
  const rows = await db.query<{
    id: string;
    station_id: string;
    label: string | null;
    created_at: string;
  }>(`SELECT * FROM saved_stations WHERE user_id = $1 ORDER BY created_at DESC`, [user.id]);

  const allStations = await listStations();
  const stationMap = new Map(allStations.map((s) => [s.id, s]));

  const saved = rows.rows
    .map((r) => ({
      id: r.id,
      stationId: r.station_id,
      label: r.label,
      createdAt: r.created_at,
      station: stationMap.get(r.station_id) ?? null,
    }))
    .filter((item) => item.station !== null);

  return NextResponse.json({ authenticated: true, saved });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to bookmark stations" }, { status: 401 });
  }
  const body = await request.json();
  const parsed = SaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const db = await getDb();
  const id = `save-${crypto.randomUUID()}`;
  await db.query(
    `INSERT INTO saved_stations (id, user_id, station_id, label)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, station_id) DO UPDATE SET label = EXCLUDED.label`,
    [id, user.id, parsed.data.stationId, parsed.data.label ?? null]
  );

  return NextResponse.json({ ok: true, stationId: parsed.data.stationId }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const stationId = request.nextUrl.searchParams.get("stationId");
  if (!stationId) return NextResponse.json({ error: "Missing stationId" }, { status: 400 });

  const db = await getDb();
  await db.query(
    `DELETE FROM saved_stations WHERE user_id = $1 AND station_id = $2`,
    [user.id, stationId]
  );
  return NextResponse.json({ ok: true });
}
