import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const db = await getDb();
    const res = await db.query<{
      id: string;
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
      notes: string | null;
    }>(`SELECT * FROM vehicles WHERE is_catalog = TRUE ORDER BY make, model`);

    const catalog = res.rows.map((r) => ({
      id: r.id,
      isCatalog: true,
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
      notes: r.notes,
    }));

    return NextResponse.json({ catalog });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load EV catalog" },
      { status: 500 }
    );
  }
}
