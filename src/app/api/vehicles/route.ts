import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

const VehicleSchema = z.object({
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(60),
  variant: z.string().max(80).optional().nullable(),
  year: z.number().int().min(2010).max(2030).optional().nullable(),
  batteryCapacityKwh: z.number().positive().max(300),
  supportedConnectors: z
    .array(z.enum(["CCS2", "TYPE_2", "CHADEMO", "GBT_DC", "GBT_AC", "CCS1", "TYPE_1"]))
    .min(1),
  maxAcKw: z.number().min(0).max(50),
  maxDcKw: z.number().min(0).max(400),
  currentSocPct: z.number().int().min(0).max(100),
  targetSocPct: z.number().int().min(1).max(100),
  isDefault: z.boolean().optional().default(true),
  notes: z.string().max(300).optional().nullable(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ vehicles: [], authenticated: false });
  }
  const db = await getDb();
  const res = await db.query<{
    id: string;
    user_id: string;
    make: string;
    model: string;
    variant: string | null;
    year: number | null;
    battery_capacity_kwh: number;
    supported_connectors: string;
    max_ac_kw: number;
    max_dc_kw: number;
    current_soc_pct: number;
    target_soc_pct: number;
    is_default: boolean;
    notes: string | null;
  }>(
    `SELECT * FROM vehicles WHERE user_id = $1 AND is_catalog = FALSE ORDER BY is_default DESC, created_at DESC`,
    [user.id]
  );

  return NextResponse.json({
    authenticated: true,
    vehicles: res.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      isCatalog: false,
      make: r.make,
      model: r.model,
      variant: r.variant,
      year: r.year,
      batteryCapacityKwh: Number(r.battery_capacity_kwh),
      supportedConnectors: JSON.parse(r.supported_connectors),
      maxAcKw: Number(r.max_ac_kw),
      maxDcKw: Number(r.max_dc_kw),
      currentSocPct: Number(r.current_soc_pct),
      targetSocPct: Number(r.target_soc_pct),
      isDefault: Boolean(r.is_default),
      notes: r.notes,
    })),
  });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to save vehicles to your account" }, { status: 401 });
  }
  const body = await request.json();
  const parsed = VehicleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid vehicle data", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = await getDb();
  const id = `veh-${crypto.randomUUID()}`;
  const d = parsed.data;
  if (d.isDefault) {
    await db.query(`UPDATE vehicles SET is_default = FALSE WHERE user_id = $1`, [user.id]);
  }
  await db.query(
    `INSERT INTO vehicles (
      id, user_id, is_catalog, make, model, variant, year, battery_capacity_kwh,
      supported_connectors, max_ac_kw, max_dc_kw, current_soc_pct, target_soc_pct, is_default, notes
    ) VALUES ($1, $2, FALSE, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      id,
      user.id,
      d.make,
      d.model,
      d.variant ?? null,
      d.year ?? null,
      d.batteryCapacityKwh,
      JSON.stringify(d.supportedConnectors),
      d.maxAcKw,
      d.maxDcKw,
      d.currentSocPct,
      d.targetSocPct,
      d.isDefault,
      d.notes ?? null,
    ]
  );

  return NextResponse.json({ id, ...d, isCatalog: false }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const db = await getDb();
  await db.query(`DELETE FROM vehicles WHERE id = $1 AND user_id = $2`, [id, user.id]);
  return NextResponse.json({ ok: true });
}
