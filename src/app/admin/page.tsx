"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Database,
  GitMerge,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { ChargingStation, ConnectorType, UserReportItem } from "@/types/ev";
import { formatRelativeTime } from "@/lib/utils";

interface AdminOverview {
  summary: {
    totalActiveStations: number;
    verifiedStations: number;
    liveDataStations: number;
    missingLiveStations: number;
    openReports: number;
    duplicateCandidatesCount: number;
  };
  coverageByCity: Array<{
    city: string;
    total: number;
    verified: number;
    liveEnabled: number;
    missingLive: number;
  }>;
  operators: Array<{
    id: string;
    name: string;
    slug: string;
    integration_type: string;
    is_verified: boolean;
  }>;
  ingestionRuns: Array<{
    id: string;
    adapter_name: string;
    status: string;
    fetched_count: number;
    upserted_count: number;
    deduped_count: number;
    error_message: string | null;
    finished_at: string | null;
  }>;
  reports: UserReportItem[];
  duplicates: Array<{
    primaryId: string;
    primaryName: string;
    primaryCity: string;
    duplicateId: string;
    duplicateName: string;
    distanceMeters: number;
    reason: string;
  }>;
  stations: ChargingStation[];
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [newStation, setNewStation] = useState({
    name: "",
    address: "",
    city: "Islamabad",
    province: "ICT",
    latitude: "33.6844",
    longitude: "73.0479",
    connectorType: "CCS2" as ConnectorType,
    maxPowerKw: "60",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/overview");
      if (res.status === 403) {
        setError("Administrator role required. Sign in with the Admin Demo account to review governance tools.");
        return;
      }
      const json = (await res.json()) as AdminOverview;
      setData(json);
    } catch {
      setError("Failed to load admin overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleTriggerSync = async () => {
    setSyncing(true);
    setBanner(null);
    try {
      const res = await fetch("/api/ingest/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = (await res.json()) as {
        summaries?: Array<{ adapterName: string; status: string; fetchedCount: number }>;
      };
      setBanner(
        `Sync finished: ${(json.summaries ?? [])
          .map((s) => `${s.adapterName}=${s.status}(${s.fetchedCount})`)
          .join(", ")}`
      );
      await load();
    } finally {
      setSyncing(false);
    }
  };

  const handleVerifyStation = async (id: string) => {
    await fetch("/api/admin/stations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, verificationStatus: "verified" }),
    });
    await load();
  };

  const handleRemoveStation = async (id: string) => {
    await fetch(`/api/admin/stations?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await load();
  };

  const handleMergeDuplicate = async (primaryId: string, duplicateId: string) => {
    await fetch("/api/admin/duplicates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ primaryId, duplicateId }),
    });
    setBanner("Duplicate stations merged cleanly.");
    await load();
  };

  const handleReportStatus = async (
    id: string,
    status: "reviewing" | "resolved" | "dismissed"
  ) => {
    await fetch("/api/admin/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await load();
  };

  const handleAddStation = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/stations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newStation.name,
        address: newStation.address,
        city: newStation.city,
        province: newStation.province,
        latitude: Number(newStation.latitude),
        longitude: Number(newStation.longitude),
        verificationStatus: "verified",
        connectors: [
          {
            connectorType: newStation.connectorType,
            currentType:
              newStation.connectorType === "TYPE_2" ||
              newStation.connectorType === "GBT_AC"
                ? "AC"
                : "DC",
            maxPowerKw: Number(newStation.maxPowerKw),
            quantity: 1,
          },
        ],
      }),
    });
    if (res.ok) {
      setNewStation((p) => ({ ...p, name: "", address: "" }));
      setBanner("Verified station added to registry.");
      await load();
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-6xl p-8 text-sm text-slate-400">Loading admin console...</div>;
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="glass-panel rounded-3xl p-8 space-y-4">
          <ShieldCheck className="h-10 w-10 text-emerald-400 mx-auto" />
          <h1 className="text-xl font-bold text-white">Admin Governance Console</h1>
          <p className="text-xs text-slate-400">{error}</p>
          <Link
            href="/auth/login"
            className="inline-flex rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950"
          >
            Sign In (Admin Demo Available)
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-emerald-400" /> Admin Data & Network Console
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Verify stations, monitor adapter pipelines, merge duplicates, triage reports, and track
            city coverage across Pakistan.
          </p>
        </div>

        <button
          type="button"
          onClick={handleTriggerSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Running Adapters..." : "Run Live Ingestion Sync"}
        </button>
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {banner}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Active Stations", val: data.summary.totalActiveStations, color: "text-white" },
          { label: "Verified", val: data.summary.verifiedStations, color: "text-emerald-400" },
          { label: "Live Telemetry", val: data.summary.liveDataStations, color: "text-cyan-400" },
          { label: "Missing Live Data", val: data.summary.missingLiveStations, color: "text-amber-300" },
          { label: "Open Reports", val: data.summary.openReports, color: "text-rose-300" },
          { label: "Duplicate Pairs", val: data.summary.duplicateCandidatesCount, color: "text-cyan-300" },
        ].map((k) => (
          <div key={k.label} className="glass-panel rounded-2xl p-4">
            <div className="text-[11px] text-slate-400">{k.label}</div>
            <div className={`text-2xl font-bold mt-1 ${k.color}`}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Coverage by City + Adapter Health */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-400" /> Station Coverage by City
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-2">City</th>
                  <th className="py-2">Total</th>
                  <th className="py-2">Verified</th>
                  <th className="py-2">Live</th>
                  <th className="py-2">Static Only</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.coverageByCity.map((row) => (
                  <tr key={row.city}>
                    <td className="py-2 font-medium text-white">{row.city}</td>
                    <td className="py-2">{row.total}</td>
                    <td className="py-2 text-emerald-300">{row.verified}</td>
                    <td className="py-2 text-cyan-300">{row.liveEnabled}</td>
                    <td className="py-2 text-slate-400">{row.missingLive}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-6 glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" /> Adapter Runs & Operators
          </h2>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {data.ingestionRuns.length === 0 ? (
              <p className="text-xs text-slate-400">
                No adapter sync runs recorded yet. Click &ldquo;Run Live Ingestion Sync&rdquo;
                above to pull live OSM Overpass / OCM / OCPI feeds.
              </p>
            ) : (
              data.ingestionRuns.map((run) => (
                <div
                  key={run.id}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{run.adapter_name}</span>
                    <span className="text-[11px] text-emerald-300">
                      {run.status} • fetched {run.fetched_count}, upserted {run.upserted_count}, deduped {run.deduped_count}
                    </span>
                  </div>
                  {run.error_message && (
                    <div className="text-[11px] text-amber-300">{run.error_message}</div>
                  )}
                </div>
              ))
            )}
          </div>
          <div className="pt-2 border-t border-white/10">
            <div className="text-[11px] text-slate-400 mb-1.5">Registered Operators</div>
            <div className="flex flex-wrap gap-1.5">
              {data.operators.map((op) => (
                <span
                  key={op.id}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200"
                >
                  {op.name} ({op.integration_type})
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Duplicate Detection + Reports Triage */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <GitMerge className="h-4 w-4 text-cyan-400" /> Duplicate Station Detection
          </h2>
          {data.duplicates.length === 0 ? (
            <p className="text-xs text-slate-400">
              No duplicate station pairs detected within proximity/name thresholds.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.duplicates.map((d) => (
                <div
                  key={`${d.primaryId}-${d.duplicateId}`}
                  className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs space-y-2"
                >
                  <div className="text-white font-semibold">
                    {d.primaryName} ↔ {d.duplicateName}
                  </div>
                  <div className="text-slate-400">
                    {d.primaryCity} • {d.reason}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleMergeDuplicate(d.primaryId, d.duplicateId)}
                    className="rounded-lg bg-cyan-500/20 border border-cyan-500/40 px-3 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/30"
                  >
                    Merge into Primary
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">User Accuracy Reports</h2>
          {data.reports.length === 0 ? (
            <p className="text-xs text-slate-400">No user reports in queue.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {data.reports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs space-y-2"
                >
                  <div className="flex justify-between">
                    <span className="font-semibold text-white">
                      {rep.stationName} ({rep.stationCity})
                    </span>
                    <span className="uppercase text-[10px] text-amber-300">{rep.status}</span>
                  </div>
                  <p className="text-slate-300">{rep.description}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleReportStatus(rep.id, "resolved")}
                      className="rounded bg-emerald-500/20 px-2.5 py-1 text-[11px] text-emerald-300"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReportStatus(rep.id, "dismissed")}
                      className="rounded bg-white/10 px-2.5 py-1 text-[11px] text-slate-300"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Station + Station Verification Table */}
      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAddStation}
          className="lg:col-span-4 glass-panel rounded-2xl p-5 space-y-3 text-xs h-fit"
        >
          <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-emerald-400" /> Add Verified Station
          </h2>
          <input
            required
            placeholder="Station Name"
            value={newStation.name}
            onChange={(e) => setNewStation({ ...newStation, name: e.target.value })}
            className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
          />
          <input
            required
            placeholder="Address"
            value={newStation.address}
            onChange={(e) => setNewStation({ ...newStation, address: e.target.value })}
            className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              placeholder="City"
              value={newStation.city}
              onChange={(e) => setNewStation({ ...newStation, city: e.target.value })}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
            <input
              required
              placeholder="Province"
              value={newStation.province}
              onChange={(e) => setNewStation({ ...newStation, province: e.target.value })}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="any"
              required
              value={newStation.latitude}
              onChange={(e) => setNewStation({ ...newStation, latitude: e.target.value })}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
            <input
              type="number"
              step="any"
              required
              value={newStation.longitude}
              onChange={(e) => setNewStation({ ...newStation, longitude: e.target.value })}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newStation.connectorType}
              onChange={(e) =>
                setNewStation({ ...newStation, connectorType: e.target.value as ConnectorType })
              }
              className="rounded-xl border border-white/15 bg-slate-900 px-2 py-2 text-white"
            >
              <option value="CCS2">CCS2</option>
              <option value="TYPE_2">Type 2</option>
              <option value="CHADEMO">CHAdeMO</option>
              <option value="GBT_DC">GB/T DC</option>
              <option value="GBT_AC">GB/T AC</option>
            </select>
            <input
              type="number"
              required
              value={newStation.maxPowerKw}
              onChange={(e) => setNewStation({ ...newStation, maxPowerKw: e.target.value })}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-500 py-2 font-semibold text-slate-950"
          >
            Add Station
          </button>
        </form>

        <div className="lg:col-span-8 glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">
            Station Registry & Verification ({data.stations.length})
          </h2>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-2">Station</th>
                  <th className="py-2">City</th>
                  <th className="py-2">Source</th>
                  <th className="py-2">Synced</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.stations.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 font-medium text-white">
                      <Link href={`/stations/${s.id}`} className="hover:text-emerald-300">
                        {s.name}
                      </Link>
                    </td>
                    <td className="py-2 text-slate-300">{s.city}</td>
                    <td className="py-2 text-slate-400">{s.dataSource}</td>
                    <td className="py-2 text-slate-400">{formatRelativeTime(s.lastSyncedAt)}</td>
                    <td className="py-2">
                      {s.verificationStatus === "verified" ? (
                        <span className="text-emerald-300">Verified</span>
                      ) : (
                        <span className="text-amber-300">{s.verificationStatus}</span>
                      )}
                    </td>
                    <td className="py-2 text-right space-x-2">
                      {s.verificationStatus !== "verified" && (
                        <button
                          type="button"
                          onClick={() => handleVerifyStation(s.id)}
                          className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-1 text-[10px] text-emerald-300"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Verify
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveStation(s.id)}
                        className="inline-flex items-center rounded bg-rose-500/15 p-1 text-rose-300 hover:bg-rose-500/30"
                        title="Deactivate station"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
