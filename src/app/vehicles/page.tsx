"use client";

import React, { useState } from "react";
import {
  BatteryCharging,
  Calculator,
  Car,
  CheckCircle2,
  GitCompare,
  Plus,
  Trash2,
  Zap,
} from "lucide-react";
import { PAKISTAN_EV_CATALOG } from "@/data/pakistan-vehicles";
import { useVehicle } from "@/components/VehicleContext";
import { ConnectorType, VehicleProfile } from "@/types/ev";
import { cn, formatConnectorLabel } from "@/lib/utils";

const ALL_PLUGS: ConnectorType[] = [
  "CCS2",
  "TYPE_2",
  "CHADEMO",
  "GBT_DC",
  "GBT_AC",
  "CCS1",
  "TYPE_1",
];

export default function VehiclesPage() {
  const { activeVehicle, setActiveVehicle, savedVehicles, refreshSavedVehicles } =
    useVehicle();

  const [form, setForm] = useState<VehicleProfile>(activeVehicle);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Side-by-side comparison state
  const [compareA, setCompareA] = useState(PAKISTAN_EV_CATALOG[0].id);
  const [compareB, setCompareB] = useState(PAKISTAN_EV_CATALOG[1].id);

  // EV vs Petrol calculator state
  const [monthlyKm, setMonthlyKm] = useState(1200);
  const [petrolPricePkr, setPetrolPricePkr] = useState(255);
  const [petrolKmPerLiter, setPetrolKmPerLiter] = useState(13);
  const [evRatePkrPerKwh, setEvRatePkrPerKwh] = useState(65);

  const selectPreset = (preset: VehicleProfile) => {
    setForm(preset);
    setActiveVehicle(preset);
    setStatusMsg(`Active EV switched to ${preset.make} ${preset.model}.`);
  };

  const togglePlug = (plug: ConnectorType) => {
    setForm((prev) => {
      const exists = prev.supportedConnectors.includes(plug);
      const next = exists
        ? prev.supportedConnectors.filter((p) => p !== plug)
        : [...prev.supportedConnectors, plug];
      return { ...prev, supportedConnectors: next.length > 0 ? next : [plug] };
    });
  };

  const handleApplyAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setActiveVehicle(form);
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.status === 401) {
        setStatusMsg(
          "Applied locally to your browser session. Sign in to sync vehicles to the database."
        );
      } else if (res.ok) {
        await refreshSavedVehicles();
        setStatusMsg("Vehicle profile applied and saved to your account.");
      } else {
        setStatusMsg("Applied locally (could not save to server).");
      }
    } catch {
      setStatusMsg("Applied locally (offline).");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSaved = async (id: string) => {
    await fetch(`/api/vehicles?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await refreshSavedVehicles();
  };

  const energyNeeded = Math.max(
    0,
    ((form.targetSocPct - form.currentSocPct) / 100) * form.batteryCapacityKwh
  );
  const estDcMin =
    form.maxDcKw > 0
      ? Math.round((energyNeeded / form.maxDcKw) * 60 * (form.targetSocPct > 80 ? 1.18 : 1.08))
      : null;
  const estAcMin =
    form.maxAcKw > 0 ? Math.round((energyNeeded / form.maxAcKw) * 60 * 1.08) : null;

  const evA = PAKISTAN_EV_CATALOG.find((v) => v.id === compareA) ?? PAKISTAN_EV_CATALOG[0];
  const evB = PAKISTAN_EV_CATALOG.find((v) => v.id === compareB) ?? PAKISTAN_EV_CATALOG[1];

  const evConsumptionKwhPerKm =
    activeVehicle.batteryCapacityKwh /
    Math.max(100, activeVehicle.rangeKm ?? activeVehicle.batteryCapacityKwh * 6.5);
  const monthlyPetrolCost = Math.round(
    (monthlyKm / Math.max(1, petrolKmPerLiter)) * petrolPricePkr
  );
  const monthlyEvCost = Math.round(monthlyKm * evConsumptionKwhPerKm * evRatePkrPerKwh);
  const monthlySavings = monthlyPetrolCost - monthlyEvCost;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-white flex items-center gap-2.5">
          <Car className="h-6 w-6 text-[#d4ff3a]" />
          EV Garage, Comparison &amp; Fuel Savings
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Configure your EV profile, compare popular electric cars in Pakistan side by side, and
          estimate charging time vs. petrol savings.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Presets + Saved Vehicles */}
        <div className="lg:col-span-5 space-y-5">
          <div className="glass-panel rounded-3xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-white">
              Popular EVs in Pakistan ({PAKISTAN_EV_CATALOG.length} Models)
            </h2>
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {PAKISTAN_EV_CATALOG.map((ev) => {
                const isActive =
                  activeVehicle.make === ev.make &&
                  activeVehicle.model === ev.model &&
                  activeVehicle.variant === ev.variant;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => selectPreset(ev)}
                    className={cn(
                      "w-full text-left rounded-2xl border p-3 transition-colors",
                      isActive
                        ? "border-[#d4ff3a] bg-[#d4ff3a]/10"
                        : "border-white/10 bg-[#181a1f] hover:border-white/25"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">
                        {ev.make} {ev.model}{" "}
                        <span className="text-zinc-400 font-normal">{ev.variant}</span>
                      </span>
                      {isActive && <CheckCircle2 className="h-4 w-4 text-[#d4ff3a]" />}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-zinc-400">
                      <span>{ev.rangeKm ?? "—"} km</span>
                      <span>• {ev.batteryCapacityKwh} kWh</span>
                      <span>
                        • {ev.maxDcKw > 0 ? `DC ${ev.maxDcKw} kW` : `AC ${ev.maxAcKw} kW`}
                      </span>
                      <span>• {ev.supportedConnectors.join(", ")}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {savedVehicles.length > 0 && (
            <div className="glass-panel rounded-3xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-white">Your Saved Vehicles</h2>
              <div className="space-y-2">
                {savedVehicles.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#181a1f] p-3 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => selectPreset(v)}
                      className="text-left flex-1"
                    >
                      <div className="font-bold text-white">
                        {v.make} {v.model}
                      </div>
                      <div className="text-zinc-400">
                        {v.batteryCapacityKwh} kWh • {v.supportedConnectors.join(", ")}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(v.id)}
                      className="p-1.5 text-zinc-400 hover:text-[#ff5a1f]"
                      title="Delete vehicle"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Custom Configurator */}
        <form
          onSubmit={handleApplyAndSave}
          className="lg:col-span-7 glass-panel rounded-3xl p-6 space-y-5"
        >
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Plus className="h-4 w-4 text-[#d4ff3a]" /> Configure Vehicle Specifications
          </h2>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="text-zinc-400">Manufacturer</span>
              <input
                required
                value={form.make}
                onChange={(e) => setForm({ ...form, make: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-zinc-400">Model</span>
              <input
                required
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1.5">
                <span className="text-zinc-400">Battery (kWh)</span>
                <input
                  type="number"
                  step="0.1"
                  min={5}
                  max={250}
                  required
                  value={form.batteryCapacityKwh}
                  onChange={(e) =>
                    setForm({ ...form, batteryCapacityKwh: Number(e.target.value) })
                  }
                  className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-zinc-400">Range (km)</span>
                <input
                  type="number"
                  min={50}
                  max={1000}
                  value={form.rangeKm ?? 400}
                  onChange={(e) => setForm({ ...form, rangeKm: Number(e.target.value) })}
                  className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1.5">
                <span className="text-zinc-400">Max AC (kW)</span>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={43}
                  value={form.maxAcKw}
                  onChange={(e) => setForm({ ...form, maxAcKw: Number(e.target.value) })}
                  className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-zinc-400">Max DC (kW)</span>
                <input
                  type="number"
                  step="1"
                  min={0}
                  max={350}
                  value={form.maxDcKw}
                  onChange={(e) => setForm({ ...form, maxDcKw: Number(e.target.value) })}
                  className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
                />
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs text-zinc-400">Supported Charging Connectors</span>
            <div className="flex flex-wrap gap-2">
              {ALL_PLUGS.map((plug) => {
                const active = form.supportedConnectors.includes(plug);
                return (
                  <button
                    key={plug}
                    type="button"
                    onClick={() => togglePlug(plug)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold",
                      active
                        ? "border-[#d4ff3a] bg-[#d4ff3a] text-[#0b0c0e]"
                        : "border-white/10 bg-[#181a1f] text-zinc-300"
                    )}
                  >
                    {formatConnectorLabel(plug)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 rounded-2xl border border-white/10 bg-[#181a1f] p-4">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Current Battery %</span>
                <span className="font-bold text-amber-300">{form.currentSocPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={95}
                value={form.currentSocPct}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setForm({
                    ...form,
                    currentSocPct: val,
                    targetSocPct: Math.max(form.targetSocPct, val + 5),
                  });
                }}
                className="w-full accent-[#d4ff3a]"
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Desired Target %</span>
                <span className="font-bold text-[#d4ff3a]">{form.targetSocPct}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={form.targetSocPct}
                onChange={(e) =>
                  setForm({
                    ...form,
                    targetSocPct: Math.max(form.currentSocPct + 1, Number(e.target.value)),
                  })
                }
                className="w-full accent-[#d4ff3a]"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#d4ff3a]/30 bg-[#d4ff3a]/5 p-4 space-y-2 text-xs">
            <div className="font-bold text-[#d4ff3a] flex items-center gap-1.5">
              <BatteryCharging className="h-4 w-4" /> Estimated Charging Session (Profile
              Calculation — Not Operator Data)
            </div>
            <div className="grid sm:grid-cols-3 gap-3 pt-1">
              <div>
                <div className="text-zinc-400">Energy Required</div>
                <div className="text-base font-extrabold text-white">
                  {energyNeeded.toFixed(1)} kWh
                </div>
              </div>
              <div>
                <div className="text-zinc-400">Est. Max DC Time</div>
                <div className="text-base font-extrabold text-[#d4ff3a]">
                  {estDcMin !== null ? `~${estDcMin} min` : "DC Unsupported"}
                </div>
              </div>
              <div>
                <div className="text-zinc-400">Est. Max AC Time</div>
                <div className="text-base font-extrabold text-white">
                  {estAcMin !== null ? `~${estAcMin} min` : "AC Unsupported"}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-[#d4ff3a] px-5 py-2.5 text-xs font-extrabold text-[#0b0c0e] hover:bg-[#e2ff6e] disabled:opacity-50"
            >
              <Zap className="h-4 w-4" />
              {saving ? "Saving..." : "Apply & Save Active Vehicle"}
            </button>
            {statusMsg && <span className="text-xs text-[#d4ff3a]">{statusMsg}</span>}
          </div>
        </form>
      </div>

      {/* PlugPK-inspired Side-by-Side Comparison + EV vs Petrol Calculator */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <GitCompare className="h-5 w-5 text-[#d4ff3a]" /> Compare Pakistani EVs Side by Side
          </h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <select
              value={compareA}
              onChange={(e) => setCompareA(e.target.value)}
              className="rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white font-semibold"
            >
              {PAKISTAN_EV_CATALOG.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.make} {v.model} ({v.variant ?? ""})
                </option>
              ))}
            </select>
            <select
              value={compareB}
              onChange={(e) => setCompareB(e.target.value)}
              className="rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white font-semibold"
            >
              {PAKISTAN_EV_CATALOG.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.make} {v.model} ({v.variant ?? ""})
                </option>
              ))}
            </select>
          </div>

          <table className="w-full text-xs text-left">
            <tbody className="divide-y divide-white/10">
              <tr>
                <td className="py-2 text-zinc-400">Range</td>
                <td className="py-2 font-bold text-white">{evA.rangeKm ?? "—"} km</td>
                <td className="py-2 font-bold text-[#d4ff3a]">{evB.rangeKm ?? "—"} km</td>
              </tr>
              <tr>
                <td className="py-2 text-zinc-400">Battery</td>
                <td className="py-2 text-white">{evA.batteryCapacityKwh} kWh</td>
                <td className="py-2 text-white">{evB.batteryCapacityKwh} kWh</td>
              </tr>
              <tr>
                <td className="py-2 text-zinc-400">DC Peak</td>
                <td className="py-2 text-white">{evA.maxDcKw > 0 ? `${evA.maxDcKw} kW` : "AC Only"}</td>
                <td className="py-2 text-white">{evB.maxDcKw > 0 ? `${evB.maxDcKw} kW` : "AC Only"}</td>
              </tr>
              <tr>
                <td className="py-2 text-zinc-400">AC Max</td>
                <td className="py-2 text-white">{evA.maxAcKw} kW</td>
                <td className="py-2 text-white">{evB.maxAcKw} kW</td>
              </tr>
              <tr>
                <td className="py-2 text-zinc-400">Connectors</td>
                <td className="py-2 text-zinc-300">{evA.supportedConnectors.join(", ")}</td>
                <td className="py-2 text-zinc-300">{evB.supportedConnectors.join(", ")}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Calculator className="h-5 w-5 text-[#d4ff3a]" /> EV vs. Petrol Running Cost (PKR)
          </h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-400">Monthly Distance (km)</span>
              <input
                type="number"
                min={50}
                value={monthlyKm}
                onChange={(e) => setMonthlyKm(Number(e.target.value))}
                className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Petrol Price (PKR/L)</span>
              <input
                type="number"
                min={50}
                value={petrolPricePkr}
                onChange={(e) => setPetrolPricePkr(Number(e.target.value))}
                className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Petrol Car Avg (km/L)</span>
              <input
                type="number"
                min={4}
                value={petrolKmPerLiter}
                onChange={(e) => setPetrolKmPerLiter(Number(e.target.value))}
                className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Electricity Rate (PKR/kWh)</span>
              <input
                type="number"
                min={10}
                value={evRatePkrPerKwh}
                onChange={(e) => setEvRatePkrPerKwh(Number(e.target.value))}
                className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-1 text-center">
            <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
              <div className="text-[10px] text-zinc-400">Petrol / Month</div>
              <div className="text-sm font-extrabold text-[#ff5a1f] mt-1">
                PKR {monthlyPetrolCost.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
              <div className="text-[10px] text-zinc-400">EV / Month</div>
              <div className="text-sm font-extrabold text-white mt-1">
                PKR {monthlyEvCost.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl border border-[#d4ff3a]/40 bg-[#d4ff3a]/10 p-3">
              <div className="text-[10px] text-[#d4ff3a]">Est. Savings / Yr</div>
              <div className="text-sm font-extrabold text-[#d4ff3a] mt-1">
                PKR {(monthlySavings * 12).toLocaleString()}
              </div>
            </div>
          </div>
          <p className="text-[10px] text-zinc-500">
            Estimated using {activeVehicle.make} {activeVehicle.model} efficiency (
            {(evConsumptionKwhPerKm * 100).toFixed(1)} kWh/100 km) and user-entered tariffs.
          </p>
        </div>
      </div>
    </div>
  );
}
