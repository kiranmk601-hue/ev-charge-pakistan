import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { createManualStation, listStations } from "@/lib/stations-repo";

const AdminStationCreateSchema = z.object({
  name: z.string().min(3).max(120),
  address: z.string().min(5).max(200),
  city: z.string().min(2).max(60),
  province: z.string().min(2).max(60),
  latitude: z.number().min(23).max(38),
  longitude: z.number().min(60).max(78),
  operatorId: z.string().optional().nullable(),
  openingHoursSummary: z.string().optional(),
  is247: z.boolean().optional().default(false),
  verificationStatus: z
    .enum(["verified", "community_reported", "unverified"])
    .default("verified"),
  sourceUrl: z.string().optional().nullable(),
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
  pricePerKwh: z.number().positive().optional().nullable(),
});

const AdminStationPatchSchema = z.object({
  id: z.string().min(1),
  verificationStatus: z
    .enum(["verified", "community_reported", "unverified"])
    .optional(),
  isActive: z.boolean().optional(),
  name: z.string().min(3).optional(),
  address: z.string().min(3).optional(),
  city: z.string().min(2).optional(),
  is247: z.boolean().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin required" }, { status: 403 });
  }
  const stations = await listStations({ includeInactive: true });
  return NextResponse.json({ stations });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin required" }, { status: 403 });
  }
  const body = await request.json();
  const parsed = AdminStationCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid station input", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const station = await createManualStation({
    ...parsed.data,
    dataSource: "verified_public_registry",
  });
  return NextResponse.json({ station }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin required" }, { status: 403 });
  }
  const body = await request.json();
  const parsed = AdminStationPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  const db = await getDb();
  const d = parsed.data;
  const nowIso = new Date().toISOString();

  if (d.verificationStatus) {
    await db.query(
      `UPDATE charging_stations
       SET verification_status = $1,
           last_verified_at = CASE WHEN $1 = 'verified' THEN $2 ELSE last_verified_at END,
           updated_at = $2
       WHERE id = $3`,
      [d.verificationStatus, nowIso, d.id]
    );
  }
  if (typeof d.isActive === "boolean") {
    await db.query(
      `UPDATE charging_stations SET is_active = $1, updated_at = $2 WHERE id = $3`,
      [d.isActive, nowIso, d.id]
    );
  }
  if (d.name || d.address || d.city || typeof d.is247 === "boolean") {
    await db.query(
      `UPDATE charging_stations
       SET name = COALESCE($1, name),
           address = COALESCE($2, address),
           city = COALESCE($3, city),
           is_24_7 = COALESCE($4, is_24_7),
           updated_at = $5
       WHERE id = $6`,
      [d.name ?? null, d.address ?? null, d.city ?? null, d.is247 ?? null, nowIso, d.id]
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin required" }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  const db = await getDb();
  await db.query(`UPDATE charging_stations SET is_active = FALSE WHERE id = $1`, [id]);
  return NextResponse.json({ ok: true });
}
