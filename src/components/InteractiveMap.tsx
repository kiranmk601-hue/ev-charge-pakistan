"use client";

import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet.markercluster";
import { Compass, Layers, LocateFixed, Maximize2 } from "lucide-react";
import { ChargingStation } from "@/types/ev";

interface InteractiveMapProps {
  stations: ChargingStation[];
  selectedStationId?: string | null;
  onSelectStation: (station: ChargingStation) => void;
  userLocation?: { lat: number; lng: number } | null;
  center: { lat: number; lng: number };
  zoom: number;
  routePolyline?: Array<[number, number]>;
  onRequestLocation?: () => void;
}

function getStationMarkerStyle(station: ChargingStation): {
  bg: string;
  text: string;
  ring: string;
  label: string;
} {
  const hasAvail = station.connectors.some((c) => c.status === "AVAILABLE");
  const hasBusy = station.connectors.some(
    (c) => c.status === "OCCUPIED" || c.status === "CHARGING"
  );
  const allBroken =
    station.connectors.length > 0 &&
    station.connectors.every((c) => c.status === "OUT_OF_SERVICE");

  if (hasAvail) {
    return { bg: "#22c55e", text: "#052e16", ring: "#bbf7d0", label: "Live Available" };
  }
  if (hasBusy) {
    return { bg: "#ffb020", text: "#1c1002", ring: "#fde68a", label: "Busy" };
  }
  if (allBroken) {
    return { bg: "#ff5a1f", text: "#ffffff", ring: "#fed7aa", label: "Out of Service" };
  }
  return {
    bg: "#d4ff3a",
    text: "#0b0c0e",
    ring: "#f7fee7",
    label: "Static / Live Unavailable",
  };
}

export function InteractiveMap({
  stations,
  selectedStationId,
  onSelectStation,
  userLocation,
  center,
  zoom,
  routePolyline,
  onRequestLocation,
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterGroupRef = useRef<L.MarkerClusterGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.Polyline | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const [tileMode, setTileMode] = useState<"dark" | "osm">("dark");

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const cluster = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 44,
      spiderfyOnMaxZoom: true,
    });
    map.addLayer(cluster);

    const userGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tiles;
    clusterGroupRef.current = cluster;
    userLayerRef.current = userGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      clusterGroupRef.current = null;
      userLayerRef.current = null;
      routeLayerRef.current = null;
      tileLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (tileMode === "dark") {
      el.classList.add("evpk-dark-tiles");
    } else {
      el.classList.remove("evpk-dark-tiles");
    }
  }, [tileMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([center.lat, center.lng], zoom, { animate: true });
  }, [center.lat, center.lng, zoom]);

  useEffect(() => {
    const cluster = clusterGroupRef.current;
    if (!cluster) return;
    cluster.clearLayers();

    for (const st of stations) {
      const style = getStationMarkerStyle(st);
      const isSelected = st.id === selectedStationId;
      const maxKw = Math.max(0, ...st.connectors.map((c) => c.maxPowerKw));
      const verifiedTariff = st.pricing?.find(
        (p) => p.isVerified && p.pricePerKwh !== null
      );
      const badgeLabel = verifiedTariff
        ? `${Math.round(maxKw)}kW · ₨${verifiedTariff.pricePerKwh}`
        : maxKw > 0
          ? `${Math.round(maxKw)}kW`
          : "EV";

      const icon = L.divIcon({
        className: "evpk-station-pin",
        html: `<div style="
          display:inline-flex;align-items:center;justify-content:center;gap:3px;
          padding:${isSelected ? "5px 10px" : "4px 8px"};
          border-radius:9999px;
          background:${style.bg};
          border:2px solid ${isSelected ? "#ffffff" : "#0b0c0e"};
          color:${style.text};
          font-size:${isSelected ? "11px" : "10px"};
          font-weight:800;
          white-space:nowrap;
          box-shadow:0 4px 16px rgba(0,0,0,0.65);
          transform:translate(-50%,-50%);
        ">⚡ ${badgeLabel}</div>`,
        iconSize: [0, 0],
      });

      const marker = L.marker([st.latitude, st.longitude], { icon });
      marker.bindTooltip(
        `<div style="font-size:12px;font-weight:700;">${st.name}</div>
         <div style="font-size:11px;color:#9ca3af;">${st.city} • ${maxKw} kW • ${style.label}</div>`,
        { direction: "top", offset: [0, -18] }
      );
      marker.on("click", () => onSelectStation(st));
      cluster.addLayer(marker);
    }
  }, [stations, selectedStationId, onSelectStation]);

  useEffect(() => {
    const userGroup = userLayerRef.current;
    if (!userGroup) return;
    userGroup.clearLayers();
    if (!userLocation) return;

    L.circle([userLocation.lat, userLocation.lng], {
      radius: 350,
      color: "#d4ff3a",
      fillColor: "#d4ff3a",
      fillOpacity: 0.14,
      weight: 1.5,
    }).addTo(userGroup);

    const userIcon = L.divIcon({
      className: "evpk-user-pin",
      html: `<div style="width:16px;height:16px;border-radius:9999px;background:#d4ff3a;border:3px solid #0b0c0e;box-shadow:0 0 14px #d4ff3a;transform:translate(-50%,-50%);"></div>`,
      iconSize: [0, 0],
    });
    L.marker([userLocation.lat, userLocation.lng], { icon: userIcon })
      .bindTooltip("Your Location")
      .addTo(userGroup);
  }, [userLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (routeLayerRef.current) {
      map.removeLayer(routeLayerRef.current);
      routeLayerRef.current = null;
    }
    if (routePolyline && routePolyline.length >= 2) {
      const poly = L.polyline(routePolyline, {
        color: "#d4ff3a",
        weight: 5,
        opacity: 0.92,
      }).addTo(map);
      routeLayerRef.current = poly;
      map.fitBounds(poly.getBounds(), { padding: [50, 50] });
    }
  }, [routePolyline]);

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || stations.length === 0) return;
    const bounds = L.latLngBounds(stations.map((s) => [s.latitude, s.longitude]));
    map.fitBounds(bounds, { padding: [45, 45], maxZoom: 13 });
  };

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-3xl border border-white/10 bg-[#0b0c0e]"
      style={{ minHeight: "460px" }}
    >
      <div ref={containerRef} className="h-full w-full z-0" style={{ minHeight: "460px" }} />

      {/* Top-right Map Controls */}
      <div className="absolute top-3 right-3 z-[400] flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setTileMode((m) => (m === "dark" ? "osm" : "dark"))}
          className="glass-panel flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-[#d4ff3a]/50 transition-colors"
          title="Switch map basemap (Dark Carbon vs OSM Street)"
        >
          <Layers className="h-3.5 w-3.5 text-[#d4ff3a]" />
          <span>{tileMode === "dark" ? "Dark Map" : "OSM Street"}</span>
        </button>

        {onRequestLocation && (
          <button
            type="button"
            onClick={onRequestLocation}
            className="glass-panel flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-[#d4ff3a]/50 transition-colors"
            title="Detect my GPS location"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[#d4ff3a]" />
            <span>My GPS</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleFitAll}
          className="glass-panel flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-[#d4ff3a]/50 transition-colors"
          title="Fit visible stations"
        >
          <Maximize2 className="h-3.5 w-3.5 text-zinc-300" />
          <span>Fit All</span>
        </button>
      </div>

      {/* Bottom-left Legend */}
      <div className="absolute bottom-3 left-3 z-[400] glass-panel rounded-full px-3.5 py-1.5 text-[11px] text-zinc-300 hidden sm:flex items-center gap-3">
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-green-500" /> Live Available
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Busy
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5a1f]" /> Out of Service
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d4ff3a]" /> Static / Unverified Live
        </span>
        <span className="flex items-center gap-1 text-zinc-400 border-l border-white/10 pl-2">
          <Compass className="h-3 w-3" /> OpenStreetMap + Leaflet
        </span>
      </div>
    </div>
  );
}
