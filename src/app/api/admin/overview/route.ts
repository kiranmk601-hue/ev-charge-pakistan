import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listStations, findDuplicateCandidates } from "@/lib/stations-repo";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
  }

  const db = await getDb();
  const stations = await listStations({ includeInactive: true });
  const activeStations = stations.filter((s) => s.isActive);
  const duplicates = await findDuplicateCandidates();

  const cityMap = new Map<
    string,
    { city: string; total: number; verified: number; liveEnabled: number; missingLive: number }
  >();
  for (const s of activeStations) {
    const entry = cityMap.get(s.city) ?? {
      city: s.city,
      total: 0,
      verified: 0,
      liveEnabled: 0,
      missingLive: 0,
    };
    entry.total++;
    if (s.verificationStatus === "verified") entry.verified++;
    if (s.liveStatusSupported) entry.liveEnabled++;
    else entry.missingLive++;
    cityMap.set(s.city, entry);
  }

  const operators = await db.query<{
    id: string;
    name: string;
    slug: string;
    integration_type: string;
    is_verified: boolean;
  }>(`SELECT id, name, slug, integration_type, is_verified FROM operators ORDER BY name`);

  const runs = await db.query<{
    id: string;
    adapter_name: string;
    status: string;
    fetched_count: number;
    upserted_count: number;
    deduped_count: number;
    error_message: string | null;
    started_at: string;
    finished_at: string | null;
  }>(`SELECT * FROM ingestion_runs ORDER BY started_at DESC LIMIT 20`);

  const reports = await db.query<{
    id: string;
    station_id: string;
    station_name: string;
    station_city: string;
    report_type: string;
    description: string;
    reported_status: string | null;
    status: string;
    created_at: string;
  }>(
    `SELECT r.*, s.name AS station_name, s.city AS station_city
     FROM user_reports r
     JOIN charging_stations s ON s.id = r.station_id
     ORDER BY r.status = 'open' DESC, r.created_at DESC
     LIMIT 50`
  );

  return NextResponse.json({
    summary: {
      totalActiveStations: activeStations.length,
      verifiedStations: activeStations.filter((s) => s.verificationStatus === "verified").length,
      liveDataStations: activeStations.filter((s) => s.liveStatusSupported).length,
      missingLiveStations: activeStations.filter((s) => !s.liveStatusSupported).length,
      openReports: reports.rows.filter((r) => r.status === "open" || r.status === "reviewing").length,
      duplicateCandidatesCount: duplicates.length,
    },
    coverageByCity: Array.from(cityMap.values()).sort((a, b) => b.total - a.total),
    operators: operators.rows,
    ingestionRuns: runs.rows,
    reports: reports.rows.map((r) => ({
      id: r.id,
      stationId: r.station_id,
      stationName: r.station_name,
      stationCity: r.station_city,
      reportType: r.report_type,
      description: r.description,
      reportedStatus: r.reported_status,
      status: r.status,
      createdAt: r.created_at,
    })),
    duplicates,
    stations: activeStations,
  });
}
