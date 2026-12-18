import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, History } from "lucide-react";
import { getStationById } from "@/lib/stations-repo";
import { getDb } from "@/lib/db";
import { StationDetailPanel } from "@/components/StationDetailPanel";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function StationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const station = await getStationById(id);
  if (!station) {
    notFound();
  }

  const db = await getDb();
  const updates = await db.query<{
    id: string;
    previous_status: string;
    new_status: string;
    source: string;
    recorded_at: string;
  }>(
    `SELECT au.id, au.previous_status, au.new_status, au.source, au.recorded_at
     FROM availability_updates au
     JOIN charging_connectors cc ON cc.id = au.connector_id
     WHERE cc.station_id = $1
     ORDER BY au.recorded_at DESC
     LIMIT 12`,
    [id]
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 py-8 space-y-6">
      <Link
        href="/map"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Interactive Map
      </Link>

      <div className="glass-panel rounded-3xl p-6">
        <StationDetailPanel station={station} />
      </div>

      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <History className="h-4 w-4 text-emerald-400" /> Telemetry & Status Change Log
        </h3>
        {updates.rows.length === 0 ? (
          <p className="text-xs text-slate-400">
            No live telemetry events recorded yet. This station currently relies on static or
            community-verified metadata.
          </p>
        ) : (
          <div className="space-y-2 text-xs">
            {updates.rows.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2"
              >
                <span>
                  {u.previous_status} → <strong className="text-emerald-300">{u.new_status}</strong>{" "}
                  <span className="text-slate-400">({u.source})</span>
                </span>
                <span className="text-slate-400">{formatRelativeTime(u.recorded_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
