"use client";

import React from "react";
import Link from "next/link";
import { Car, Gauge, BatteryCharging, Zap } from "lucide-react";
import { useVehicle } from "@/components/VehicleContext";

export function HomeYourCarCard() {
  const { activeVehicle } = useVehicle();
  const estRange =
    activeVehicle.rangeKm ?? Math.round(activeVehicle.batteryCapacityKwh * 6.5);

  return (
    <div className="glass-panel rounded-3xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] font-medium text-zinc-400 flex items-center gap-1.5">
            <Car className="h-3.5 w-3.5 text-[#d4ff3a]" /> Your Active Car
          </div>
          <h3 className="text-lg font-extrabold text-white mt-0.5">
            {activeVehicle.make} {activeVehicle.model}
          </h3>
          {activeVehicle.variant && (
            <p className="text-[11px] text-zinc-400">{activeVehicle.variant}</p>
          )}
        </div>
        <Link
          href="/vehicles"
          className="rounded-full border border-white/15 bg-[#181a1f] px-3.5 py-1.5 text-xs font-semibold text-white hover:border-[#d4ff3a]/50 transition-colors"
        >
          Change
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
          <div className="flex items-center gap-1 text-[10px] text-zinc-400">
            <Gauge className="h-3 w-3 text-[#d4ff3a]" /> Range
          </div>
          <div className="text-lg font-extrabold text-white mt-1">
            {estRange} <span className="text-xs font-medium text-zinc-400">km</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
          <div className="flex items-center gap-1 text-[10px] text-zinc-400">
            <BatteryCharging className="h-3 w-3 text-[#d4ff3a]" /> Battery
          </div>
          <div className="text-lg font-extrabold text-white mt-1">
            {activeVehicle.batteryCapacityKwh}{" "}
            <span className="text-xs font-medium text-zinc-400">kWh</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
          <div className="flex items-center gap-1 text-[10px] text-zinc-400">
            <Zap className="h-3 w-3 text-[#d4ff3a]" /> DC Peak
          </div>
          <div className="text-lg font-extrabold text-[#d4ff3a] mt-1">
            {activeVehicle.maxDcKw > 0 ? activeVehicle.maxDcKw : activeVehicle.maxAcKw}{" "}
            <span className="text-xs font-medium text-zinc-400">
              {activeVehicle.maxDcKw > 0 ? "kW" : "kW AC"}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs pt-1">
        <span className="text-zinc-400">
          Plugs: <strong className="text-zinc-200">{activeVehicle.supportedConnectors.join(", ")}</strong>
        </span>
        <Link href="/route-planner" className="text-[#d4ff3a] font-semibold hover:underline">
          Plan range trip →
        </Link>
      </div>
    </div>
  );
}
