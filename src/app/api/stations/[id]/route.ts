import { NextRequest, NextResponse } from "next/server";
import { getStationById } from "@/lib/stations-repo";
import { getDb } from "@/lib/db";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const station = await getStationById(id);
    if (!station) {
      return NextResponse.json({ error: "Station not found" }, { status: 404 });
    }

    const db = await getDb();
    const recentUpdates = await db.query<{
      id: string;
      connector_id: string;
      previous_status: string;
      new_status: string;
      source: string;
      recorded_at: string;
    }>(
      `SELECT au.id, au.connector_id, au.previous_status, au.new_status, au.source, au.recorded_at
       FROM availability_updates au
       JOIN charging_connectors cc ON cc.id = au.connector_id
       WHERE cc.station_id = $1
       ORDER BY au.recorded_at DESC
       LIMIT 10`,
      [id]
    );

    return NextResponse.json({
      station,
      recentUpdates: recentUpdates.rows,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch station" },
      { status: 500 }
    );
  }
}
