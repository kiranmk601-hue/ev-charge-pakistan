"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  MapPin,
  Navigation,
  Phone,
  Route,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { ChargingStation } from "@/types/ev";
import { ConnectorStatusBadge, StationFreshnessTag } from "@/components/StationStatusBadge";
import { formatConnectorLabel, formatRelativeTime } from "@/lib/utils";
import { useVehicle } from "@/components/VehicleContext";
import { estimateChargingTime, findCompatibleConnectors } from "@/lib/allocator";

interface StationDetailPanelProps {
  station: ChargingStation;
  drivingDistanceKm?: number | null;
  drivingDurationMin?: number | null;
  onClose?: () => void;
  onPreviewRoute?: (station: ChargingStation) => void;
}

export function StationDetailPanel({
  station,
  drivingDistanceKm,
  drivingDurationMin,
  onClose,
  onPreviewRoute,
}: StationDetailPanelProps) {
  const { activeVehicle } = useVehicle();
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportType, setReportType] = useState<
    "wrong_location" | "wrong_status" | "wrong_price" | "out_of_service" | "duplicate" | "missing_info"
  >("wrong_status");
  const [reportText, setReportText] = useState("");
  const [reportResult, setReportResult] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const compatibleConnectors = findCompatibleConnectors(station, activeVehicle);
  const isCompatible = compatibleConnectors.length > 0;
  const bestCompatible = [...compatibleConnectors].sort(
    (a, b) => b.maxPowerKw - a.maxPowerKw
  )[0];
  const chargeEstimate = bestCompatible
    ? estimateChargingTime(activeVehicle, bestCompatible)
    : null;

  const totalPoints = station.connectors.reduce((sum, c) => sum + (c.quantity || 1), 0);
  const availablePoints = station.connectors
    .filter((c) => c.status === "AVAILABLE")
    .reduce((sum, c) => sum + (c.quantity || 1), 0);
  const maxStationKw = Math.max(0, ...station.connectors.map((c) => c.maxPowerKw));

  const verifiedPrice = station.pricing?.find(
    (p) => p.isVerified && p.pricePerKwh !== null
  );
  const estimatedCostPkr =
    verifiedPrice && chargeEstimate
      ? Math.round(verifiedPrice.pricePerKwh! * chargeEstimate.energyKwh)
      : null;

  const handleSave = async () => {
    setSavedNotice(null);
    const res = await fetch("/api/saved-stations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stationId: station.id }),
    });
    if (res.status === 401) {
      setSavedNotice("Sign in first to bookmark stations.");
      return;
    }
    if (res.ok) {
      setSavedNotice("Saved to your account.");
    } else {
      setSavedNotice("Could not save station.");
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setReportResult(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stationId: station.id,
          reportType,
          description: reportText,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (res.ok) {
        setReportResult("Thank you — your report has been queued for admin review.");
        setReportText("");
      } else {
        setReportResult(json.error ?? "Failed to submit report.");
      }
    } catch {
      setReportResult("Network error while submitting report.");
    } finally {
      setSubmitting(false);
    }
  };

  const googleNavUrl = `https://www.google.com/maps/dir/?api=1&destination=${station.latitude},${station.longitude}`;

  return (
    <div className="flex flex-col gap-4 text-sm text-zinc-200">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            {station.verificationStatus === "verified" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-green-500/15 border border-green-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-green-300">
                <ShieldCheck className="h-3 w-3" /> Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800 border border-white/10 px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
                Community / Directory
              </span>
            )}
            {station.is247 && (
              <span className="rounded-full bg-[#d4ff3a]/15 border border-[#d4ff3a]/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#d4ff3a]">
                24/7
              </span>
            )}
          </div>
          <h2 className="text-lg font-bold text-white leading-snug">{station.name}</h2>
          <p className="text-xs text-zinc-400 flex items-center gap-1 mt-1">
            <MapPin className="h-3.5 w-3.5 text-[#d4ff3a] shrink-0" />
            <span>
              {station.address} ({station.city}, {station.province})
            </span>
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/10 p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
            aria-label="Close panel"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <StationFreshnessTag station={station} />

      {/* PlugPK-inspired 3-Tile Quick Specs Row */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3 text-center">
          <div className="text-base font-extrabold text-[#d4ff3a]">
            {station.liveStatusSupported ? `${availablePoints}/${totalPoints}` : `${totalPoints}`}
          </div>
          <div className="text-[10px] text-zinc-400 mt-0.5">
            {station.liveStatusSupported ? "Ports free" : "Total ports"}
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3 text-center">
          <div className="text-base font-extrabold text-white">{maxStationKw}</div>
          <div className="text-[10px] text-zinc-400 mt-0.5">kW peak</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3 text-center">
          <div className="text-base font-extrabold text-white">
            {drivingDurationMin != null
              ? `${drivingDurationMin}m`
              : station.distanceKm != null
                ? `${station.distanceKm}km`
                : "—"}
          </div>
          <div className="text-[10px] text-zinc-400 mt-0.5">
            {drivingDistanceKm != null ? `${drivingDistanceKm} km` : "Distance"}
          </div>
        </div>
      </div>

      {/* PlugPK-inspired Primary Volt-Lime Directions CTA Row */}
      <div className="grid grid-cols-2 gap-2">
        <a
          href={googleNavUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-1.5 rounded-full bg-[#d4ff3a] px-3 py-2.5 text-xs font-extrabold text-[#0b0c0e] hover:bg-[#e2ff6e] transition-colors"
        >
          <Navigation className="h-3.5 w-3.5" /> Directions
        </a>

        {onPreviewRoute ? (
          <button
            type="button"
            onClick={() => onPreviewRoute(station)}
            className="flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#181a1f] px-3 py-2.5 text-xs font-semibold text-white hover:border-[#d4ff3a]/50 transition-colors"
          >
            <Route className="h-3.5 w-3.5 text-[#d4ff3a]" /> Draw Route
          </button>
        ) : (
          <Link
            href={`/stations/${station.id}`}
            className="flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#181a1f] px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
          >
            Full Details
          </Link>
        )}
      </div>

      {/* Your Car Fit Check Card */}
      <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3.5 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-white">
            Your Car Fit Check: {activeVehicle.make} {activeVehicle.model}
          </span>
          {isCompatible ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#d4ff3a]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Fits
            </span>
          ) : (
            <span className="text-[11px] font-bold text-[#ff5a1f]">Incompatible</span>
          )}
        </div>
        {isCompatible && chargeEstimate ? (
          <p className="text-[11px] text-zinc-300 leading-relaxed">
            Est. <strong>~{chargeEstimate.minutes} min</strong> ({chargeEstimate.energyKwh} kWh for{" "}
            {activeVehicle.currentSocPct}%→{activeVehicle.targetSocPct}%).{" "}
            {estimatedCostPkr !== null
              ? `Est. PKR ${estimatedCostPkr} (verified tariff).`
              : "Cost unverified (no verified PKR tariff)."}
            <span className="block text-zinc-500 mt-0.5">{chargeEstimate.basis} — profile estimate.</span>
          </p>
        ) : (
          <p className="text-[11px] text-zinc-400">
            This station does not match your EV&apos;s supported plugs ({activeVehicle.supportedConnectors.join(", ")}) or AC/DC limits.
          </p>
        )}
      </div>

      {/* Connectors */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Connectors ({totalPoints} points)
          </h3>
          <span className="text-[10px] uppercase tracking-wider text-zinc-500">
            {station.liveStatusSupported ? "Live Feed" : "As Reported"}
          </span>
        </div>
        <div className="space-y-2">
          {station.connectors.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#181a1f] px-3.5 py-2.5"
            >
              <div>
                <div className="flex items-center gap-2 font-semibold text-white text-xs">
                  <Zap className="h-3.5 w-3.5 text-[#d4ff3a]" />
                  <span>{formatConnectorLabel(c.connectorType)}</span>
                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-mono">
                    {c.maxPowerKw} kW {c.currentType}
                  </span>
                  {c.quantity > 1 && (
                    <span className="text-[11px] text-zinc-400">×{c.quantity}</span>
                  )}
                </div>
                {c.lastStatusAt && (
                  <div className="text-[10px] text-zinc-400 mt-0.5">
                    Updated {formatRelativeTime(c.lastStatusAt)} ({c.statusSource})
                  </div>
                )}
              </div>
              <ConnectorStatusBadge connector={c} />
            </div>
          ))}
        </div>
      </div>

      {/* Amenities */}
      {station.amenities.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {station.amenities.map((a) => (
            <span
              key={a}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-zinc-300"
            >
              {a}
            </span>
          ))}
        </div>
      )}

      {/* Pricing, Operator, Hours, GPS */}
      <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3.5 space-y-2 text-xs">
        <div className="flex justify-between gap-2">
          <span className="text-zinc-400">Charging Tariff</span>
          <span className="font-semibold text-white text-right">
            {verifiedPrice
              ? `PKR ${verifiedPrice.pricePerKwh}/kWh (Verified)`
              : "Price unverified by operator"}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-zinc-400 flex items-center gap-1">
            <Clock className="h-3 w-3" /> Hours
          </span>
          <span className="text-zinc-200 text-right">{station.openingHours.summary}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-zinc-400">Operator</span>
          <span className="text-zinc-200 text-right">
            {station.operator?.name ?? "Independent / Community"}
          </span>
        </div>
        {station.contactPhone && (
          <div className="flex justify-between gap-2">
            <span className="text-zinc-400 flex items-center gap-1">
              <Phone className="h-3 w-3" /> Contact
            </span>
            <span className="text-zinc-200">{station.contactPhone}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span className="text-zinc-400">GPS Coordinates</span>
          <span className="font-mono text-zinc-300">
            {station.latitude.toFixed(5)}, {station.longitude.toFixed(5)}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-zinc-400">Last Verified</span>
          <span className="text-zinc-300">
            {station.lastVerifiedAt ? formatRelativeTime(station.lastVerifiedAt) : "Not yet verified"}
          </span>
        </div>
        {station.sourceUrl && (
          <div className="flex justify-between gap-2 pt-1.5 border-t border-white/10">
            <span className="text-zinc-400">Attribution</span>
            <a
              href={station.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[#d4ff3a] hover:underline inline-flex items-center gap-1"
            >
              Source Record <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </div>

      {/* Secondary Actions */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleSave}
          className="flex items-center justify-center gap-1.5 rounded-full border border-white/10 bg-[#181a1f] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10"
        >
          <Bookmark className="h-3.5 w-3.5 text-[#d4ff3a]" /> Save Station
        </button>

        <button
          type="button"
          onClick={() => setReportOpen((prev) => !prev)}
          className="flex items-center justify-center gap-1.5 rounded-full border border-white/10 bg-[#181a1f] px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10"
        >
          <Flag className="h-3.5 w-3.5 text-[#ff5a1f]" /> Report Issue
        </button>
      </div>

      {savedNotice && (
        <div className="rounded-xl border border-[#d4ff3a]/30 bg-[#d4ff3a]/10 px-3 py-2 text-xs text-[#d4ff3a]">
          {savedNotice}{" "}
          {savedNotice.includes("Sign in") && (
            <Link href="/auth/login" className="underline font-bold ml-1">
              Sign in
            </Link>
          )}
        </div>
      )}

      {!reportOpen && (
        <Link
          href={`/stations/${station.id}`}
          className="text-center text-xs text-[#d4ff3a] hover:underline"
        >
          Open full station page →
        </Link>
      )}

      {reportOpen && (
        <form
          onSubmit={handleReportSubmit}
          className="rounded-2xl border border-[#ff5a1f]/30 bg-[#ff5a1f]/5 p-3.5 space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#ff5a1f]">
            <AlertTriangle className="h-3.5 w-3.5" /> Report Incorrect Information
          </div>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as typeof reportType)}
            className="w-full rounded-xl border border-white/15 bg-[#0b0c0e] px-2.5 py-2 text-xs text-white"
          >
            <option value="wrong_status">Wrong charger status / offline</option>
            <option value="wrong_location">Wrong GPS pin / address</option>
            <option value="wrong_price">Incorrect tariff / price</option>
            <option value="out_of_service">Charger out of service</option>
            <option value="duplicate">Duplicate station entry</option>
            <option value="missing_info">Missing connector or hours info</option>
          </select>
          <textarea
            required
            minLength={5}
            rows={2}
            value={reportText}
            onChange={(e) => setReportText(e.target.value)}
            placeholder="Describe what you observed at this station..."
            className="w-full rounded-xl border border-white/15 bg-[#0b0c0e] px-2.5 py-2 text-xs text-white placeholder:text-zinc-500"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="rounded-full px-3 py-1 text-xs text-zinc-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-full bg-[#ff5a1f] px-3.5 py-1 text-xs font-bold text-white disabled:opacity-50"
            >
              {submitting ? "Sending..." : "Submit Report"}
            </button>
          </div>
          {reportResult && (
            <p className="text-[11px] text-[#d4ff3a]">{reportResult}</p>
          )}
        </form>
      )}
    </div>
  );
}
