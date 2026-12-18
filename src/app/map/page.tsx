"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Filter,
  LocateFixed,
  RefreshCw,
  Search,
  Sparkles,
  WifiOff,
  Zap,
} from "lucide-react";
import { PAKISTAN_CITIES } from "@/data/pakistan-cities";
import {
  AllocationMode,
  ChargingStation,
  ConnectorType,
  CurrentType,
  RecommendedStation,
} from "@/types/ev";
import { useVehicle } from "@/components/VehicleContext";
import { StationDetailPanel } from "@/components/StationDetailPanel";
import { ConnectorStatusBadge } from "@/components/StationStatusBadge";
import { cn, formatRelativeTime } from "@/lib/utils";

const InteractiveMap = dynamic(
  () => import("@/components/InteractiveMap").then((m) => m.InteractiveMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-3xl border border-white/10 bg-[#0b0c0e] text-sm text-zinc-400">
        Loading interactive Pakistan map...
      </div>
    ),
  }
);

const ALL_CONNECTORS: Array<{ value: ConnectorType; label: string }> = [
  { value: "CCS2", label: "CCS2" },
  { value: "TYPE_2", label: "Type 2" },
  { value: "CHADEMO", label: "CHAdeMO" },
  { value: "GBT_DC", label: "GB/T DC" },
  { value: "GBT_AC", label: "GB/T AC" },
];

const AMENITY_FILTERS = ["Food Court", "Prayer Area", "Restrooms", "Parking"];

function MapDiscoveryContent() {
  const searchParams = useSearchParams();
  const initialCityParam = searchParams.get("city") ?? "All Pakistan";
  const initialQueryParam = searchParams.get("q") ?? "";
  const initialCityObj =
    PAKISTAN_CITIES.find((c) => c.name.toLowerCase() === initialCityParam.toLowerCase()) ??
    PAKISTAN_CITIES[0];

  const { activeVehicle } = useVehicle();

  const [selectedCity, setSelectedCity] = useState(initialCityObj.name);
  const [mapCenter, setMapCenter] = useState({
    lat: initialCityObj.latitude,
    lng: initialCityObj.longitude,
  });
  const [mapZoom, setMapZoom] = useState(initialCityObj.defaultZoom);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState(initialQueryParam);
  const [geocodeHint, setGeocodeHint] = useState<string | null>(null);
  const [radiusKm, setRadiusKm] = useState<number | "all">("all");
  const [connectors, setConnectors] = useState<ConnectorType[]>([]);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [currentType, setCurrentType] = useState<"ALL" | CurrentType>("ALL");
  const [minPowerKw, setMinPowerKw] = useState(0);
  const [maxPricePkr, setMaxPricePkr] = useState<string>("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [open247Only, setOpen247Only] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [compatibleOnly, setCompatibleOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [loadingStations, setLoadingStations] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);
  const [pollSeconds, setPollSeconds] = useState<number>(60);

  const [allocMode, setAllocMode] = useState<AllocationMode>("best_overall");
  const [recommendations, setRecommendations] = useState<RecommendedStation[]>([]);
  const [loadingAlloc, setLoadingAlloc] = useState(false);
  const [routingWarning, setRoutingWarning] = useState<string | null>(null);

  const [selectedStation, setSelectedStation] = useState<ChargingStation | null>(null);
  const [routePolyline, setRoutePolyline] = useState<Array<[number, number]>>([]);

  const activeOrigin = useMemo(
    () => userLocation ?? mapCenter,
    [userLocation, mapCenter]
  );

  const fetchStations = useCallback(async () => {
    setLoadingStations(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams();
      params.set("lat", String(activeOrigin.lat));
      params.set("lng", String(activeOrigin.lng));
      if (radiusKm !== "all") params.set("radiusKm", String(radiusKm));
      if (selectedCity !== "All Pakistan") params.set("city", selectedCity);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (connectors.length > 0) params.set("connectors", connectors.join(","));
      if (currentType !== "ALL") params.set("currentType", currentType);
      if (minPowerKw > 0) params.set("minKw", String(minPowerKw));
      if (maxPricePkr && Number(maxPricePkr) > 0) {
        params.set("maxPricePkr", maxPricePkr);
      }
      if (availableOnly) params.set("availableOnly", "true");
      if (open247Only) params.set("open247", "true");
      if (verifiedOnly) params.set("verifiedOnly", "true");

      const res = await fetch(`/api/stations?${params.toString()}`);
      if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
      const json = (await res.json()) as {
        stations: ChargingStation[];
        fetchedAt: string;
      };
      setStations(json.stations ?? []);
      setLastFetchedAt(json.fetchedAt);
    } catch (err) {
      setFetchError(
        err instanceof Error
          ? err.message
          : "Network offline or server unreachable."
      );
    } finally {
      setLoadingStations(false);
    }
  }, [
    activeOrigin.lat,
    activeOrigin.lng,
    radiusKm,
    selectedCity,
    searchQuery,
    connectors,
    currentType,
    minPowerKw,
    maxPricePkr,
    availableOnly,
    open247Only,
    verifiedOnly,
  ]);

  useEffect(() => {
    void fetchStations();
  }, [fetchStations]);

  useEffect(() => {
    if (pollSeconds <= 0) return;
    const timer = setInterval(() => {
      void fetchStations();
    }, pollSeconds * 1000);
    return () => clearInterval(timer);
  }, [pollSeconds, fetchStations]);

  const runAllocator = useCallback(async () => {
    setLoadingAlloc(true);
    setRoutingWarning(null);
    try {
      const res = await fetch("/api/allocator/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: activeOrigin,
          mode: allocMode,
          includeIncompatible: !compatibleOnly,
          radiusKm,
          vehicle: activeVehicle,
          filters: {
            city: selectedCity !== "All Pakistan" ? selectedCity : undefined,
            connectors: connectors.length > 0 ? connectors : undefined,
            currentType,
            minPowerKw: minPowerKw > 0 ? minPowerKw : undefined,
            availableOnly,
            open247Only,
            verifiedOnly,
          },
        }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        recommendations: RecommendedStation[];
        routingWarning?: string;
      };
      setRecommendations(json.recommendations ?? []);
      setRoutingWarning(json.routingWarning ?? null);
    } catch {
      // Ignore transient error
    } finally {
      setLoadingAlloc(false);
    }
  }, [
    activeOrigin,
    allocMode,
    compatibleOnly,
    radiusKm,
    activeVehicle,
    selectedCity,
    connectors,
    currentType,
    minPowerKw,
    availableOnly,
    open247Only,
    verifiedOnly,
  ]);

  useEffect(() => {
    void runAllocator();
  }, [runAllocator]);

  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus("Geolocation is not supported by your browser. Select a city instead.");
      return;
    }
    setGpsStatus("Requesting GPS coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(coords);
        setMapCenter(coords);
        setMapZoom(12);
        setSelectedCity("All Pakistan");
        setGpsStatus("Live GPS active.");
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus(
            "GPS permission denied. Showing city fallback — select any Pakistani city or search an address."
          );
        } else {
          setGpsStatus("GPS signal unavailable. Please select a city or search an address.");
        }
      },
      { timeout: 10000 }
    );
  };

  const handleCityChange = (cityName: string) => {
    setSelectedCity(cityName);
    const cityObj = PAKISTAN_CITIES.find((c) => c.name === cityName);
    if (cityObj) {
      setMapCenter({ lat: cityObj.latitude, lng: cityObj.longitude });
      setMapZoom(cityObj.defaultZoom);
    }
  };

  const handleGeocodeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setGeocodeHint("Searching Pakistani locations...");
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(searchQuery.trim())}`);
      const data = (await res.json()) as {
        results?: Array<{ displayName: string; lat: number; lng: number; source: string }>;
        warning?: string;
      };
      if (data.results && data.results.length > 0) {
        const top = data.results[0];
        setMapCenter({ lat: top.lat, lng: top.lng });
        setMapZoom(13);
        setSelectedCity("All Pakistan");
        setGeocodeHint(`Centered on: ${top.displayName} (${top.source})`);
      } else {
        setGeocodeHint(data.warning ?? "Location not found; filtered station list by text.");
      }
    } catch {
      setGeocodeHint("Geocoder unreachable; filtered loaded stations by text.");
    }
  };

  const handlePreviewRoute = async (station: ChargingStation) => {
    try {
      const res = await fetch("/api/routes/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: activeOrigin,
          destination: { lat: station.latitude, lng: station.longitude },
          vehicle: activeVehicle,
        }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        route: { polyline: Array<[number, number]>; warning?: string };
      };
      setRoutePolyline(json.route.polyline ?? []);
      if (json.route.warning) setRoutingWarning(json.route.warning);
    } catch {
      setRoutingWarning("Could not draw route while offline.");
    }
  };

  const toggleConnector = (val: ConnectorType) => {
    setConnectors((prev) =>
      prev.includes(val) ? prev.filter((c) => c !== val) : [...prev, val]
    );
  };

  const toggleAmenity = (amenity: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  };

  const matchesAmenity = useCallback(
    (st: ChargingStation) => {
      if (selectedAmenities.length === 0) return true;
      const joined = st.amenities.join(" ").toLowerCase();
      return selectedAmenities.every((a) => joined.includes(a.toLowerCase()));
    },
    [selectedAmenities]
  );

  const visibleStations = useMemo(() => {
    return stations.filter((s) => {
      if (!matchesAmenity(s)) return false;
      if (!compatibleOnly) return true;
      return s.connectors.some(
        (c) =>
          activeVehicle.supportedConnectors.includes(c.connectorType) &&
          (c.currentType === "DC" ? activeVehicle.maxDcKw > 0 : activeVehicle.maxAcKw > 0)
      );
    });
  }, [stations, compatibleOnly, activeVehicle, matchesAmenity]);

  const visibleRecommendations = useMemo(
    () => recommendations.filter((r) => matchesAmenity(r.station)),
    [recommendations, matchesAmenity]
  );

  const selectedRec = useMemo(
    () => recommendations.find((r) => r.station.id === selectedStation?.id),
    [recommendations, selectedStation]
  );

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 p-3 sm:p-4 lg:h-[calc(100vh-4rem)] lg:overflow-hidden">
      {/* Top Control Bar */}
      <div className="glass-panel rounded-3xl p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleGeocodeSearch} className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search a city, area or charger (e.g. F-11 Islamabad)..."
              className="w-full rounded-full border border-white/10 bg-[#0b0c0e] pl-10 pr-24 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#d4ff3a]/60 focus:outline-none"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-[#d4ff3a] px-3 py-1 text-[11px] font-extrabold text-[#0b0c0e] hover:bg-[#e2ff6e]"
            >
              Locate
            </button>
          </form>

          <select
            value={selectedCity}
            onChange={(e) => handleCityChange(e.target.value)}
            className="rounded-full border border-white/10 bg-[#0b0c0e] px-3.5 py-2 text-xs text-white"
            aria-label="Select city"
          >
            {PAKISTAN_CITIES.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={String(radiusKm)}
            onChange={(e) =>
              setRadiusKm(e.target.value === "all" ? "all" : Number(e.target.value))
            }
            className="rounded-full border border-white/10 bg-[#0b0c0e] px-3.5 py-2 text-xs text-white"
            aria-label="Radius filter"
          >
            <option value="all">Any Distance</option>
            <option value="5">Within 5 km</option>
            <option value="10">Within 10 km</option>
            <option value="25">Within 25 km</option>
            <option value="50">Within 50 km</option>
            <option value="100">Within 100 km</option>
          </select>

          <button
            type="button"
            onClick={handleRequestLocation}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#d4ff3a]/40 bg-[#d4ff3a]/15 px-3.5 py-2 text-xs font-semibold text-[#d4ff3a] hover:bg-[#d4ff3a]/25"
          >
            <LocateFixed className="h-3.5 w-3.5" /> Use GPS
          </button>

          <button
            type="button"
            onClick={() => setFiltersOpen((p) => !p)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors",
              filtersOpen
                ? "border-[#d4ff3a] bg-[#d4ff3a] text-[#0b0c0e]"
                : "border-white/10 bg-[#181a1f] text-zinc-200 hover:border-white/25"
            )}
          >
            <Filter className="h-3.5 w-3.5" /> Filters
          </button>

          <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0b0c0e] px-3 py-1.5 text-[11px] text-zinc-300">
            <RefreshCw
              className={cn("h-3 w-3 text-[#d4ff3a]", loadingStations && "animate-spin")}
            />
            <select
              value={pollSeconds}
              onChange={(e) => setPollSeconds(Number(e.target.value))}
              className="bg-transparent text-xs text-zinc-200 focus:outline-none"
              title="Auto-refresh interval"
            >
              <option value={0} className="bg-[#14161a]">Manual</option>
              <option value={30} className="bg-[#14161a]">30s</option>
              <option value={60} className="bg-[#14161a]">60s</option>
              <option value={300} className="bg-[#14161a]">5m</option>
            </select>
          </div>
        </div>

        {/* Collapsible Smart Filters + PlugPK Amenity Chips */}
        {filtersOpen && (
          <div className="border-t border-white/10 pt-3 grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div>
              <div className="text-[11px] text-zinc-400 mb-1.5">Connector Types</div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_CONNECTORS.map((c) => {
                  const active = connectors.includes(c.value);
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => toggleConnector(c.value)}
                      className={cn(
                        "rounded-full px-2.5 py-1 border text-[11px] font-semibold",
                        active
                          ? "border-[#d4ff3a] bg-[#d4ff3a] text-[#0b0c0e]"
                          : "border-white/10 bg-[#181a1f] text-zinc-300"
                      )}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] text-zinc-400 mb-1.5">Nearby Amenities</div>
              <div className="flex flex-wrap gap-1.5">
                {AMENITY_FILTERS.map((am) => {
                  const active = selectedAmenities.includes(am);
                  return (
                    <button
                      key={am}
                      type="button"
                      onClick={() => toggleAmenity(am)}
                      className={cn(
                        "rounded-full px-2.5 py-1 border text-[11px] font-semibold",
                        active
                          ? "border-[#d4ff3a] bg-[#d4ff3a] text-[#0b0c0e]"
                          : "border-white/10 bg-[#181a1f] text-zinc-300"
                      )}
                    >
                      {am}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] text-zinc-400 mb-1.5">Charger Speed & Power</div>
              <div className="flex gap-1.5 flex-wrap">
                {(["ALL", "DC", "AC"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setCurrentType(t)}
                    className={cn(
                      "rounded-full px-2.5 py-1 border text-[11px] font-semibold",
                      currentType === t
                        ? "border-[#d4ff3a] bg-[#d4ff3a] text-[#0b0c0e]"
                        : "border-white/10 bg-[#181a1f] text-zinc-300"
                    )}
                  >
                    {t === "ALL" ? "AC & DC" : `${t} Only`}
                  </button>
                ))}
                <select
                  value={minPowerKw}
                  onChange={(e) => setMinPowerKw(Number(e.target.value))}
                  className="rounded-full border border-white/10 bg-[#0b0c0e] px-2.5 py-1 text-[11px] text-white"
                >
                  <option value={0}>Any kW</option>
                  <option value={22}>22+ kW</option>
                  <option value={50}>50+ kW</option>
                  <option value={100}>100+ kW</option>
                </select>
              </div>
            </div>

            <div>
              <div className="text-[11px] text-zinc-400 mb-1.5">Max Verified Price (PKR/kWh)</div>
              <input
                type="number"
                min={0}
                placeholder="e.g., 140 (leave blank for all)"
                value={maxPricePkr}
                onChange={(e) => setMaxPricePkr(e.target.value)}
                className="w-full rounded-full border border-white/10 bg-[#0b0c0e] px-3 py-1.5 text-xs text-white placeholder:text-zinc-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <label className="flex items-center gap-1.5 cursor-pointer accent-[#d4ff3a]">
                <input
                  type="checkbox"
                  checked={compatibleOnly}
                  onChange={(e) => setCompatibleOnly(e.target.checked)}
                />
                <span>Fits {activeVehicle.model}</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer accent-[#d4ff3a]">
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                />
                <span>Live Available</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer accent-[#d4ff3a]">
                <input
                  type="checkbox"
                  checked={open247Only}
                  onChange={(e) => setOpen247Only(e.target.checked)}
                />
                <span>24/7</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer accent-[#d4ff3a]">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                />
                <span>Verified</span>
              </label>
            </div>
          </div>
        )}

        {(gpsStatus || geocodeHint || routingWarning || fetchError) && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {gpsStatus && (
              <span className="rounded-full border border-[#d4ff3a]/30 bg-[#d4ff3a]/10 px-3 py-1 text-[#d4ff3a]">
                {gpsStatus}
              </span>
            )}
            {geocodeHint && (
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-zinc-300">
                {geocodeHint}
              </span>
            )}
            {routingWarning && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-amber-200">
                <AlertCircle className="h-3.5 w-3.5" /> {routingWarning}
              </span>
            )}
            {fetchError && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#ff5a1f]/40 bg-[#ff5a1f]/10 px-3 py-1 text-orange-200">
                <WifiOff className="h-3.5 w-3.5" /> {fetchError}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="grid lg:grid-cols-12 gap-3 flex-1 min-h-[540px] lg:overflow-hidden">
        <div className="lg:col-span-4 xl:col-span-4 glass-panel rounded-3xl p-3.5 flex flex-col gap-3 lg:overflow-y-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Sparkles className="h-4 w-4 text-[#d4ff3a]" />
              Smart Allocator ({visibleStations.length} stations)
            </div>
            {lastFetchedAt && (
              <span className="text-[10px] text-zinc-400">
                Updated {formatRelativeTime(lastFetchedAt)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5 rounded-full bg-[#0b0c0e] p-1 border border-white/10">
            {(
              [
                { id: "best_overall", label: "Best Overall" },
                { id: "nearest", label: "Nearest" },
                { id: "fastest", label: "Fastest" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setAllocMode(m.id)}
                className={cn(
                  "rounded-full py-1.5 text-[11px] font-bold transition-colors",
                  allocMode === m.id
                    ? "bg-[#d4ff3a] text-[#0b0c0e]"
                    : "text-zinc-300 hover:text-white"
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          {loadingStations || loadingAlloc ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              Computing optimal charging recommendations...
            </div>
          ) : visibleRecommendations.length === 0 && visibleStations.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-5 text-center space-y-2">
              <div className="text-sm font-bold text-white">No nearby matching stations</div>
              <p className="text-xs text-zinc-400">
                Try increasing the radius, clearing amenity chips, or switching to &ldquo;All
                Pakistan&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setRadiusKm("all");
                  setAvailableOnly(false);
                  setCompatibleOnly(false);
                  setSelectedAmenities([]);
                  setSelectedCity("All Pakistan");
                }}
                className="rounded-full bg-[#d4ff3a] px-4 py-1.5 text-xs font-bold text-[#0b0c0e]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleRecommendations.map((rec) => {
                const st = rec.station;
                const isSelected = selectedStation?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setSelectedStation(st);
                      setMapCenter({ lat: st.latitude, lng: st.longitude });
                      setMapZoom(13);
                    }}
                    className={cn(
                      "w-full text-left rounded-2xl border p-3.5 transition-all",
                      isSelected
                        ? "border-[#d4ff3a] bg-[#d4ff3a]/10"
                        : "border-white/10 bg-[#181a1f] hover:border-white/25"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#d4ff3a] text-[10px] font-extrabold text-[#0b0c0e]">
                            {rec.rank}
                          </span>
                          <span className="truncate text-xs font-bold text-white">
                            {st.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
                          {st.city} • {st.operator?.name ?? "Community"}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-[#d4ff3a]">
                        {rec.scoreBreakdown.totalScore} pts
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="text-zinc-200 font-semibold">
                        {rec.drivingDistanceKm} km • {rec.drivingDurationMin} min
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#d4ff3a] font-bold">
                        <Zap className="h-3 w-3" /> {rec.bestChargerKw} kW
                      </span>
                      {rec.estimatedChargeMinutes != null && (
                        <span className="text-zinc-300">
                          ~{rec.estimatedChargeMinutes}m est. charge
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      {st.connectors[0] && (
                        <ConnectorStatusBadge connector={st.connectors[0]} />
                      )}
                      {!rec.isCompatible && (
                        <span className="text-[10px] font-bold text-[#ff5a1f]">
                          Incompatible plug
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div
          className={cn(
            "min-h-[420px] lg:min-h-0",
            selectedStation ? "lg:col-span-5" : "lg:col-span-8"
          )}
        >
          <InteractiveMap
            stations={visibleStations}
            selectedStationId={selectedStation?.id}
            onSelectStation={(st) => setSelectedStation(st)}
            userLocation={userLocation}
            center={mapCenter}
            zoom={mapZoom}
            routePolyline={routePolyline}
            onRequestLocation={handleRequestLocation}
          />
        </div>

        {selectedStation && (
          <div className="lg:col-span-3 glass-panel rounded-3xl p-4 lg:overflow-y-auto">
            <StationDetailPanel
              station={selectedStation}
              drivingDistanceKm={selectedRec?.drivingDistanceKm}
              drivingDurationMin={selectedRec?.drivingDurationMin}
              onClose={() => setSelectedStation(null)}
              onPreviewRoute={handlePreviewRoute}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function MapPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-zinc-400">
          Loading Pakistan EV charging map...
        </div>
      }
    >
      <MapDiscoveryContent />
    </Suspense>
  );
}
