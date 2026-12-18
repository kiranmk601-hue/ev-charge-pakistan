"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, MapPin, Navigation, Trash2 } from "lucide-react";
import { ChargingStation } from "@/types/ev";
import { ConnectorStatusBadge, StationFreshnessTag } from "@/components/StationStatusBadge";

interface SavedRow {
  id: string;
  stationId: string;
  station: ChargingStation;
}

export default function SavedStationsPage() {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(true);
  const [saved, setSaved] = useState<SavedRow[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/saved-stations");
      const json = (await res.json()) as {
        authenticated: boolean;
        saved: SavedRow[];
      };
      setAuthenticated(json.authenticated);
      setSaved(json.saved ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRemove = async (stationId: string) => {
    await fetch(`/api/saved-stations?stationId=${encodeURIComponent(stationId)}`, {
      method: "DELETE",
    });
    await load();
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Bookmark className="h-6 w-6 text-emerald-400" /> Saved Charging Stations
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Quick access to your preferred city and motorway stations across Pakistan.
        </p>
      </div>

      {loading ? (
        <div className="text-sm text-slate-400">Loading saved stations...</div>
      ) : !authenticated ? (
        <div className="glass-panel rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm text-slate-300">
            Sign in to view and manage your saved stations across devices.
          </p>
          <Link
            href="/auth/login"
            className="inline-flex rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950"
          >
            Sign In
          </Link>
        </div>
      ) : saved.length === 0 ? (
        <div className="glass-panel rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm text-slate-300">You have not bookmarked any stations yet.</p>
          <Link
            href="/map"
            className="inline-flex rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950"
          >
            Browse Map
          </Link>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {saved.map((item) => (
            <div
              key={item.id}
              className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/stations/${item.station.id}`}
                      className="text-base font-semibold text-white hover:text-emerald-300"
                    >
                      {item.station.name}
                    </Link>
                    <div className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                      <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                      {item.station.address} ({item.station.city})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(item.stationId)}
                    className="p-1.5 text-slate-400 hover:text-rose-400"
                    title="Remove bookmark"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <StationFreshnessTag station={item.station} />
                {item.station.connectors[0] && (
                  <ConnectorStatusBadge connector={item.station.connectors[0]} />
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
                <Link
                  href={`/stations/${item.station.id}`}
                  className="text-cyan-400 hover:underline"
                >
                  Details & Connectors
                </Link>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${item.station.latitude},${item.station.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                >
                  <Navigation className="h-3.5 w-3.5" /> Navigate
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
