import React from "react";
import Link from "next/link";
import { Info, ShieldCheck, Zap } from "lucide-react";

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-white flex items-center gap-2.5">
          <Info className="h-7 w-7 text-emerald-400" /> About & Data Transparency
        </h1>
        <p className="text-sm text-slate-300">
          EV Charge Pakistan is built for reliability, zero fabricated telemetry, and open-data
          interoperability across Pakistan&apos;s growing EV corridors.
        </p>
      </div>

      <div className="glass-panel rounded-2xl p-6 space-y-4 text-sm text-slate-300 leading-relaxed">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" /> Four Categories of Station Data
        </h2>
        <ul className="space-y-2.5 text-xs sm:text-sm list-disc pl-5">
          <li>
            <strong className="text-emerald-300">Live Telemetry (OCPI 2.2.1 / OCPP):</strong>{" "}
            Real-time bay availability (Available, Occupied, Charging, Out of Service) received
            directly from authorized operator backends with timestamps.
          </li>
          <li>
            <strong className="text-cyan-300">Periodically Updated (Open Data):</strong>{" "}
            Synced from OpenStreetMap Overpass and Open Charge Map (`countrycode=PK`).
          </li>
          <li>
            <strong className="text-white">Static / Verified Directory:</strong>{" "}
            Station locations and connector specs verified by administrators or Google Places
            discovery, explicitly marked <em>&ldquo;Live status unavailable&rdquo;</em> when no
            real-time feed exists.
          </li>
          <li>
            <strong className="text-amber-300">Community-Reported & Estimated:</strong>{" "}
            Charging durations computed from your EV battery profile and community accuracy reports
            are always labeled separately from operator-provided figures.
          </li>
        </ul>
      </div>

      <div className="glass-panel rounded-2xl p-6 space-y-3 text-xs sm:text-sm text-slate-300">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
          <Zap className="h-5 w-5 text-cyan-400" /> Zero-Cost Open Infrastructure
        </h2>
        <p>
          Maps render via OpenStreetMap &amp; CartoDB with Leaflet, road routes &amp; ETAs run
          through OSRM, and geocoding uses Nominatim &amp; Photon—allowing the entire platform to
          run without paid API billing. Optional Google Maps Demo Key, Open Charge Map, and
          Supabase Free Tier credentials can be added in <code className="text-emerald-300">.env.local</code>.
        </p>
        <div className="pt-2 flex flex-wrap gap-3">
          <Link
            href="/map"
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950"
          >
            Open Live Map
          </Link>
          <Link
            href="/operator"
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white"
          >
            Operator Onboarding
          </Link>
        </div>
      </div>
    </div>
  );
}
