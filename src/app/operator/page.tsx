"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Compass, Plus, Radio, Zap } from "lucide-react";
import { ChargingStation, ConnectorStatus, ConnectorType } from "@/types/ev";
import { ConnectorStatusBadge } from "@/components/StationStatusBadge";

export default function OperatorDashboardPage() {
  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newCity, setNewCity] = useState("Lahore");
  const [newProvince, setNewProvince] = useState("Punjab");
  const [newLat, setNewLat] = useState("31.5204");
  const [newLng, setNewLng] = useState("74.3587");
  const [newConnector, setNewConnector] = useState<ConnectorType>("CCS2");
  const [newPower, setNewPower] = useState("60");
  const [newPrice, setNewPrice] = useState("");

  const [tariffInputs, setTariffInputs] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/operator/stations");
      if (res.status === 403) {
        setError("Sign in as an Operator (e.g., Operator Demo) or Admin to manage charging bays.");
        return;
      }
      const json = (await res.json()) as { stations: ChargingStation[] };
      setStations(json.stations ?? []);
    } catch {
      setError("Failed to load operator stations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const updateConnectorStatus = async (connectorId: string, status: ConnectorStatus) => {
    setNotice(null);
    const res = await fetch("/api/operator/stations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_connector", connectorId, status }),
    });
    if (res.ok) {
      setNotice(`Connector updated to ${status}.`);
      await load();
    }
  };

  const updateTariff = async (stationId: string) => {
    const val = Number(tariffInputs[stationId]);
    if (!val || val <= 0) return;
    const res = await fetch("/api/operator/stations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_tariff",
        stationId,
        pricePerKwh: val,
      }),
    });
    if (res.ok) {
      setNotice(`Verified tariff PKR ${val}/kWh saved.`);
      await load();
    }
  };

  const handleCreateStation = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/operator/stations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_station",
        name: newName,
        address: newAddress,
        city: newCity,
        province: newProvince,
        latitude: Number(newLat),
        longitude: Number(newLng),
        is247: true,
        openingHoursSummary: "24/7 Operator Managed",
        connectors: [
          {
            connectorType: newConnector,
            currentType: newConnector === "TYPE_2" || newConnector === "GBT_AC" ? "AC" : "DC",
            maxPowerKw: Number(newPower),
            quantity: 1,
          },
        ],
        pricePerKwh: newPrice ? Number(newPrice) : null,
      }),
    });
    if (res.ok) {
      setNewName("");
      setNewAddress("");
      setNotice("New operator station added and verified.");
      await load();
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-6xl p-8 text-sm text-slate-400">Loading operator portal...</div>;
  }

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="glass-panel rounded-3xl p-8 space-y-4">
          <Compass className="h-10 w-10 text-cyan-400 mx-auto" />
          <h1 className="text-xl font-bold text-white">Operator Portal</h1>
          <p className="text-xs text-slate-400">{error}</p>
          <Link
            href="/auth/login"
            className="inline-flex rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950"
          >
            Sign In (Operator Demo Available)
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Compass className="h-6 w-6 text-cyan-400" /> Charging Station Operator Portal
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Publish verified PKR tariffs, update bay availability, or connect your OCPP 1.6J /
          2.0.1 backend webhook.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {/* OCPP Integration Reference */}
      <div className="glass-panel rounded-2xl p-4 text-xs space-y-1.5">
        <div className="font-semibold text-cyan-300 flex items-center gap-1.5">
          <Radio className="h-4 w-4" /> OCPP 1.6J / 2.0.1 Real-Time Webhook Endpoint
        </div>
        <p className="text-slate-400">
          Configure your CSMS backend to POST{" "}
          <code className="text-emerald-300">StatusNotification</code> events to{" "}
          <code className="text-white">/api/webhooks/ocpp</code> with{" "}
          <code className="text-white">{"{ chargePointId, connectorId, evseUid, status }"}</code>.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Owned Stations */}
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-sm font-semibold text-white">
            Your Managed Stations ({stations.length})
          </h2>
          {stations.map((st) => (
            <div key={st.id} className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-white">{st.name}</div>
                  <div className="text-xs text-slate-400">
                    {st.address} • {st.city}
                  </div>
                </div>
                <Link
                  href={`/stations/${st.id}`}
                  className="text-xs text-cyan-400 hover:underline"
                >
                  View
                </Link>
              </div>

              <div className="space-y-2">
                {st.connectors.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Zap className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="font-medium text-white">
                        {c.connectorType} ({c.maxPowerKw} kW)
                      </span>
                      <ConnectorStatusBadge connector={c} />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        ["AVAILABLE", "OCCUPIED", "CHARGING", "OUT_OF_SERVICE", "UNKNOWN"] as const
                      ).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => updateConnectorStatus(c.id, status)}
                          className={`rounded-md px-2 py-1 text-[10px] font-medium border ${
                            c.status === status
                              ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                              : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                          }`}
                        >
                          {status.replaceAll("_", " ")}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1 text-xs">
                <input
                  type="number"
                  min={1}
                  placeholder={
                    st.pricing?.[0]?.pricePerKwh
                      ? `Current: PKR ${st.pricing[0].pricePerKwh}/kWh`
                      : "Set verified PKR/kWh"
                  }
                  value={tariffInputs[st.id] ?? ""}
                  onChange={(e) =>
                    setTariffInputs((prev) => ({ ...prev, [st.id]: e.target.value }))
                  }
                  className="flex-1 rounded-xl border border-white/15 bg-slate-900 px-3 py-1.5 text-white"
                />
                <button
                  type="button"
                  onClick={() => updateTariff(st.id)}
                  className="rounded-xl bg-cyan-500/20 border border-cyan-500/40 px-3 py-1.5 font-medium text-cyan-200 hover:bg-cyan-500/30"
                >
                  Save Verified Tariff
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Add Operator Station */}
        <form
          onSubmit={handleCreateStation}
          className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-3 h-fit text-xs"
        >
          <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-emerald-400" /> Register New Charging Site
          </h2>
          <input
            required
            placeholder="Station Name (e.g., PSO Liberty Market Hub)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
          />
          <input
            required
            placeholder="Street Address"
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              placeholder="City"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
            <input
              required
              placeholder="Province"
              value={newProvince}
              onChange={(e) => setNewProvince(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              type="number"
              step="any"
              placeholder="Latitude"
              value={newLat}
              onChange={(e) => setNewLat(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
            <input
              required
              type="number"
              step="any"
              placeholder="Longitude"
              value={newLng}
              onChange={(e) => setNewLng(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={newConnector}
              onChange={(e) => setNewConnector(e.target.value as ConnectorType)}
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
              placeholder="kW"
              value={newPower}
              onChange={(e) => setNewPower(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
            <input
              type="number"
              placeholder="PKR/kWh"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-500 py-2.5 font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Publish Station
          </button>
        </form>
      </div>
    </div>
  );
}
