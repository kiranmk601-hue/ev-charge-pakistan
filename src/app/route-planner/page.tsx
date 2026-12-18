"use client";

import React, { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeftRight,
  BatteryCharging,
  CloudSun,
  Navigation,
  Route,
  Zap,
} from "lucide-react";
import { PAKISTAN_CITIES } from "@/data/pakistan-cities";
import { useVehicle } from "@/components/VehicleContext";
import { ChargingStation, ConnectorInfo } from "@/types/ev";
import { ConnectorStatusBadge } from "@/components/StationStatusBadge";

const InteractiveMap = dynamic(
  () => import("@/components/InteractiveMap").then((m) => m.InteractiveMap),
  { ssr: false }
);

interface CorridorStop {
  station: ChargingStation;
  corridorDistanceKm: number;
  isCompatible: boolean;
  compatibleConnectors: ConnectorInfo[];
  estimatedChargeMinutes: number | null;
  chargeTimeBasis: string;
}

interface WeatherPoint {
  label: string;
  temperatureC: number | null;
  windKmh: number | null;
  condition: string;
}

const CORRIDOR_PRESETS = [
  { label: "Islamabad → Lahore (M-2)", from: "Islamabad", to: "Lahore" },
  { label: "Lahore → Karachi (N-5/M-5)", from: "Lahore", to: "Karachi" },
  { label: "Karachi → Hyderabad (M-9)", from: "Karachi", to: "Hyderabad" },
  { label: "Islamabad → Peshawar (M-1)", from: "Islamabad", to: "Peshawar" },
];

function RoutePlannerContent() {
  const searchParams = useSearchParams();
  const { activeVehicle, setActiveVehicle } = useVehicle();
  const selectableCities = PAKISTAN_CITIES.filter((c) => c.name !== "All Pakistan");

  const [originCity, setOriginCity] = useState(
    searchParams.get("from") || "Islamabad"
  );
  const [destCity, setDestCity] = useState(searchParams.get("to") || "Lahore");
  const [leavingSoc, setLeavingSoc] = useState(activeVehicle.currentSocPct || 53);
  const [reservePct, setReservePct] = useState(10);
  const [maxCorridorKm, setMaxCorridorKm] = useState(15);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [routeResult, setRouteResult] = useState<{
    distanceKm: number;
    durationMin: number;
    polyline: Array<[number, number]>;
    steps: Array<{ instruction: string; distanceMeters: number }>;
    source: string;
    warning?: string;
  } | null>(null);
  const [stops, setStops] = useState<CorridorStop[]>([]);
  const [weather, setWeather] = useState<WeatherPoint[]>([]);
  const [selectedStop, setSelectedStop] = useState<ChargingStation | null>(null);

  const fullRangeKm =
    activeVehicle.rangeKm ?? Math.round(activeVehicle.batteryCapacityKwh * 6.5);
  const usablePct = Math.max(0, leavingSoc - reservePct);
  const usableRangeKm = Math.round((fullRangeKm * usablePct) / 100);

  const runPlan = async (fromName = originCity, toName = destCity) => {
    const o = selectableCities.find((c) => c.name === fromName);
    const d = selectableCities.find((c) => c.name === toName);
    if (!o || !d) return;

    setLoading(true);
    setError(null);
    setActiveVehicle({ ...activeVehicle, currentSocPct: leavingSoc });

    try {
      const midLat = (o.latitude + d.latitude) / 2;
      const midLng = (o.longitude + d.longitude) / 2;

      const [routeRes, weatherRes] = await Promise.all([
        fetch("/api/routes/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            origin: { lat: o.latitude, lng: o.longitude, label: o.name },
            destination: { lat: d.latitude, lng: d.longitude, label: d.name },
            maxCorridorKm,
            vehicle: { ...activeVehicle, currentSocPct: leavingSoc },
          }),
        }),
        fetch(
          `/api/weather?points=${encodeURIComponent(
            `${o.latitude},${o.longitude},${o.name};${midLat},${midLng},Midpoint;${d.latitude},${d.longitude},${d.name}`
          )}`
        ),
      ]);

      if (!routeRes.ok) throw new Error(`Route planner returned HTTP ${routeRes.status}`);
      const json = (await routeRes.json()) as {
        route: NonNullable<typeof routeResult>;
        corridorStops: CorridorStop[];
      };
      setRouteResult(json.route);
      setStops(json.corridorStops);

      if (weatherRes.ok) {
        const wJson = (await weatherRes.json()) as { weather: WeatherPoint[] };
        setWeather(wJson.weather ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to compute route");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (searchParams.get("from") && searchParams.get("to")) {
      void runPlan(searchParams.get("from")!, searchParams.get("to")!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwap = () => {
    setOriginCity(destCity);
    setDestCity(originCity);
  };

  const rangeShortfallKm = routeResult
    ? Math.round(routeResult.distanceKm - usableRangeKm)
    : null;

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
            <Route className="h-6 w-6 text-[#d4ff3a]" /> Plan a Long Drive Around Your Range
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Range-aware corridor planner with live road geometry (OSRM), Open-Meteo trip weather,
            and compatible motorway fast chargers.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {CORRIDOR_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setOriginCity(p.from);
                setDestCity(p.to);
                void runPlan(p.from, p.to);
              }}
              className="rounded-full border border-white/15 bg-[#14161a] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#d4ff3a] hover:text-[#d4ff3a]"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* PlugPK-inspired Origin/Dest + Leaving SoC Battery Gauge */}
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 glass-panel rounded-3xl p-5 flex flex-wrap items-end gap-3 text-xs">
          <label className="space-y-1 flex-1 min-w-[150px]">
            <span className="text-zinc-400">Start City</span>
            <select
              value={originCity}
              onChange={(e) => setOriginCity(e.target.value)}
              className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2.5 text-white font-semibold"
            >
              {selectableCities.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={handleSwap}
            className="rounded-full border border-white/15 bg-[#181a1f] p-2.5 text-zinc-300 hover:border-[#d4ff3a] hover:text-[#d4ff3a]"
            title="Swap origin and destination"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>

          <label className="space-y-1 flex-1 min-w-[150px]">
            <span className="text-zinc-400">Destination City</span>
            <select
              value={destCity}
              onChange={(e) => setDestCity(e.target.value)}
              className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2.5 text-white font-semibold"
            >
              {selectableCities.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 w-32">
            <span className="text-zinc-400">Corridor</span>
            <select
              value={maxCorridorKm}
              onChange={(e) => setMaxCorridorKm(Number(e.target.value))}
              className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2.5 text-white"
            >
              <option value={5}>5 km</option>
              <option value={15}>15 km</option>
              <option value={30}>30 km</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => runPlan()}
            disabled={loading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#d4ff3a] px-6 py-2.5 text-xs font-extrabold text-[#0b0c0e] hover:bg-[#e2ff6e] disabled:opacity-50"
          >
            {loading ? "Planning..." : "Plan this route"}
          </button>
        </div>

        {/* Leaving On Battery Gauge Card */}
        <div className="lg:col-span-5 glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400 uppercase tracking-wider font-semibold flex items-center gap-1.5">
              <BatteryCharging className="h-4 w-4 text-[#d4ff3a]" />
              Leaving on ({activeVehicle.make} {activeVehicle.model})
            </span>
            <span className="text-2xl font-extrabold text-white">{leavingSoc}%</span>
          </div>

          {/* Visual Volt-Lime Battery Bar */}
          <div className="flex items-center gap-2">
            <div className="flex-1 h-7 rounded-xl border border-white/20 bg-[#0b0c0e] p-1 overflow-hidden">
              <div
                className="h-full rounded-lg bg-[#d4ff3a] transition-all"
                style={{ width: `${leavingSoc}%` }}
              />
            </div>
            <div className="h-3.5 w-1.5 rounded-r bg-white/30" />
          </div>

          <input
            type="range"
            min={10}
            max={100}
            value={leavingSoc}
            onChange={(e) => setLeavingSoc(Number(e.target.value))}
            className="w-full accent-[#d4ff3a]"
          />

          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>
              Usable range before {reservePct}% reserve:{" "}
              <strong className="text-[#d4ff3a]">{usableRangeKm} km</strong> (of {fullRangeKm} km)
            </span>
            <select
              value={reservePct}
              onChange={(e) => setReservePct(Number(e.target.value))}
              className="rounded-lg border border-white/10 bg-[#0b0c0e] px-2 py-0.5 text-[11px] text-zinc-300"
              title="Arrival reserve %"
            >
              <option value={10}>10% reserve</option>
              <option value={15}>15% reserve</option>
              <option value={20}>20% reserve</option>
            </select>
          </div>
        </div>
      </div>

      {/* Live Trip Weather Strip (Open-Meteo Free) */}
      {weather.length > 0 && (
        <div className="glass-panel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-white">
            <CloudSun className="h-4 w-4 text-[#d4ff3a]" /> Weather Along Your Trip (Open-Meteo)
          </div>
          <div className="flex flex-wrap gap-3">
            {weather.map((w) => (
              <div
                key={w.label}
                className="rounded-full border border-white/10 bg-[#181a1f] px-3 py-1 text-[11px]"
              >
                <strong className="text-white">{w.label}:</strong>{" "}
                <span className="text-[#d4ff3a] font-bold">
                  {w.temperatureC !== null ? `${w.temperatureC}°C` : "—"}
                </span>{" "}
                <span className="text-zinc-400">
                  {w.condition}
                  {w.windKmh !== null ? ` • ${w.windKmh} km/h` : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-[#ff5a1f]/40 bg-[#ff5a1f]/10 p-3 text-xs text-orange-200 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      {routeResult?.warning && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" /> {routeResult.warning}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-4 min-h-[520px]">
        <div className="lg:col-span-5 glass-panel rounded-3xl p-4 space-y-4 overflow-y-auto max-h-[600px]">
          {routeResult ? (
            <>
              {/* Range Reachability Callout */}
              <div
                className={`rounded-2xl border p-3.5 text-xs ${
                  rangeShortfallKm !== null && rangeShortfallKm > 0
                    ? "border-[#ff5a1f]/40 bg-[#ff5a1f]/10 text-orange-200"
                    : "border-[#d4ff3a]/35 bg-[#d4ff3a]/10 text-[#d4ff3a]"
                }`}
              >
                {rangeShortfallKm !== null && rangeShortfallKm > 0 ? (
                  <span>
                    <strong>Charging stop required:</strong> Route is {routeResult.distanceKm} km by
                    road — about <strong>{rangeShortfallKm} km beyond</strong> your {reservePct}%
                    arrival reserve ({usableRangeKm} km usable at {leavingSoc}%).
                  </span>
                ) : (
                  <span>
                    <strong>Reachable on current charge:</strong> {routeResult.distanceKm} km trip
                    fits within your {usableRangeKm} km usable range ({leavingSoc}% SoC).
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
                  <div className="text-zinc-400">Road Distance</div>
                  <div className="text-base font-extrabold text-white">
                    {routeResult.distanceKm} km
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
                  <div className="text-zinc-400">Drive ETA</div>
                  <div className="text-base font-extrabold text-[#d4ff3a]">
                    {Math.floor(routeResult.durationMin / 60)}h{" "}
                    {routeResult.durationMin % 60}m
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
                  <div className="text-zinc-400">Engine</div>
                  <div className="text-xs font-bold text-white uppercase mt-1">
                    {routeResult.source}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Corridor Charging Stops ({stops.length} within {maxCorridorKm} km)
                </h2>
                {stops.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-4">
                    No stations found within {maxCorridorKm} km of this route. Try expanding the
                    corridor width.
                  </p>
                ) : (
                  stops.map((stop) => (
                    <div
                      key={stop.station.id}
                      onClick={() => setSelectedStop(stop.station)}
                      className="cursor-pointer rounded-2xl border border-white/10 bg-[#181a1f] p-3.5 space-y-2 hover:border-[#d4ff3a]/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-white">
                            {stop.station.name}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {stop.station.city} • {stop.corridorDistanceKm} km off route
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            stop.isCompatible
                              ? "bg-[#d4ff3a]/15 text-[#d4ff3a]"
                              : "bg-[#ff5a1f]/15 text-[#ff5a1f]"
                          }`}
                        >
                          {stop.isCompatible ? "Fits EV" : "Incompatible"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        {stop.station.connectors[0] && (
                          <ConnectorStatusBadge connector={stop.station.connectors[0]} />
                        )}
                        {stop.estimatedChargeMinutes !== null && (
                          <span className="text-[#d4ff3a] font-semibold flex items-center gap-1">
                            <Zap className="h-3 w-3" /> ~{stop.estimatedChargeMinutes}m est.
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-1 text-[11px]">
                        <Link
                          href={`/stations/${stop.station.id}`}
                          className="text-zinc-300 hover:text-[#d4ff3a] hover:underline"
                        >
                          Station Details
                        </Link>
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${stop.station.latitude},${stop.station.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#d4ff3a] font-semibold hover:underline"
                        >
                          <Navigation className="h-3 w-3" /> Directions
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-xs text-zinc-400 space-y-2">
              <p>Select cities or click a motorway preset above to compute range &amp; stops.</p>
              <p>
                Active Vehicle:{" "}
                <strong className="text-[#d4ff3a]">
                  {activeVehicle.make} {activeVehicle.model} ({fullRangeKm} km full range)
                </strong>
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 min-h-[450px]">
          <InteractiveMap
            stations={stops.map((s) => s.station)}
            selectedStationId={selectedStop?.id}
            onSelectStation={setSelectedStop}
            center={{ lat: 31.8, lng: 72.5 }}
            zoom={6}
            routePolyline={routeResult?.polyline}
          />
        </div>
      </div>
    </div>
  );
}

export default function RoutePlannerPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-zinc-400">
          Loading range-aware route planner...
        </div>
      }
    >
      <RoutePlannerContent />
    </Suspense>
  );
}
