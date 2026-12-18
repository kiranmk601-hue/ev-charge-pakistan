import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const db = await getDb();
    const stCount = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM charging_stations WHERE is_active = TRUE`
    );
    const liveCount = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM charging_stations WHERE is_active = TRUE AND live_status_supported = TRUE`
    );
    const runs = await db.query<{
      adapter_name: string;
      status: string;
      fetched_count: number;
      upserted_count: number;
      finished_at: string | null;
      error_message: string | null;
    }>(
      `SELECT adapter_name, status, fetched_count, upserted_count, finished_at, error_message
       FROM ingestion_runs ORDER BY started_at DESC LIMIT 8`
    );

    return NextResponse.json({
      ok: true,
      dbMode: db.mode,
      activeStations: Number(stCount.rows[0]?.cnt ?? 0),
      liveStations: Number(liveCount.rows[0]?.cnt ?? 0),
      integrations: {
        mapDefault: "leaflet_osm_carto",
        routingDefault: "osrm_public",
        geocodingDefault: "nominatim_photon",
        googleDemoKeyConfigured: Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim()),
        googleServerKeyConfigured: Boolean(process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim()),
        openChargeMapKeyConfigured: Boolean(process.env.OPEN_CHARGE_MAP_API_KEY?.trim()),
        supabaseConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()),
      },
      recentIngestionRuns: runs.rows,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500 }
    );
  }
}
