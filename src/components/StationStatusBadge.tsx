import React from "react";
import { ConnectorInfo, ChargingStation } from "@/types/ev";
import { cn, formatRelativeTime, isDataStale } from "@/lib/utils";

export function ConnectorStatusBadge({ connector }: { connector: ConnectorInfo }) {
  const stale = connector.lastStatusAt
    ? isDataStale(connector.lastStatusAt, 30)
    : false;

  if (connector.status === "AVAILABLE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-green-500/35 bg-green-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-green-300">
        <span className="h-1.5 w-1.5 rounded-full bg-green-400 animate-pulse" />
        Available {stale ? "(Stale)" : ""}
      </span>
    );
  }
  if (connector.status === "OCCUPIED" || connector.status === "CHARGING") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        {connector.status === "CHARGING" ? "Charging" : "Occupied"}
      </span>
    );
  }
  if (connector.status === "OUT_OF_SERVICE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ff5a1f]/40 bg-[#ff5a1f]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#ff5a1f]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#ff5a1f]" />
        Out of Service
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#14161a] px-2.5 py-0.5 text-[11px] font-medium text-zinc-400"
      title="This operator or open-data source does not provide live telemetry."
    >
      <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
      Live status unavailable
    </span>
  );
}

export function StationFreshnessTag({ station }: { station: ChargingStation }) {
  const sourceLabel: Record<ChargingStation["dataSource"], string> = {
    ocpi: "Live OCPI 2.2.1",
    ocpp: "Live OCPP",
    operator_portal: "Operator Portal",
    verified_public_registry: "Verified Public Registry",
    osm_overpass: "OpenStreetMap",
    open_charge_map: "Open Charge Map",
    google_places: "Google Places Directory",
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <span
        className={cn(
          "rounded-full px-2.5 py-0.5 font-semibold border",
          station.liveStatusSupported
            ? "border-[#d4ff3a]/35 bg-[#d4ff3a]/10 text-[#d4ff3a]"
            : "border-white/10 bg-[#181a1f] text-zinc-300"
        )}
      >
        {station.liveStatusSupported ? "Live Telemetry" : "Static / Directory"}
      </span>
      <span className="rounded-full border border-white/10 bg-[#181a1f] px-2.5 py-0.5 text-zinc-300">
        Source: {sourceLabel[station.dataSource]}
      </span>
      <span className="text-zinc-500">
        Synced {formatRelativeTime(station.lastSyncedAt)}
      </span>
    </div>
  );
}
