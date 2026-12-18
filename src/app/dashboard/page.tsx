"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Car,
  Flag,
  LayoutDashboard,
  LogOut,
  MapPin,
  Shield,
} from "lucide-react";
import { useVehicle } from "@/components/VehicleContext";
import { ChargingStation, UserReportItem } from "@/types/ev";
import { formatRelativeTime } from "@/lib/utils";

interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: "driver" | "operator" | "admin";
}

export default function UserDashboardPage() {
  const router = useRouter();
  const { activeVehicle, savedVehicles } = useVehicle();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [saved, setSaved] = useState<Array<{ id: string; station: ChargingStation }>>([]);
  const [reports, setReports] = useState<UserReportItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/auth/me").then((r) => r.json()),
      fetch("/api/saved-stations").then((r) => r.json()),
      fetch("/api/reports").then((r) => r.json()),
    ])
      .then(([me, sv, rp]) => {
        setUser(me.user ?? null);
        setSaved(sv.saved ?? []);
        setReports(rp.reports ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/auth/login");
    router.refresh();
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl p-8 text-sm text-slate-400">
        Loading dashboard...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <div className="glass-panel rounded-3xl p-8 space-y-4">
          <LayoutDashboard className="h-10 w-10 text-emerald-400 mx-auto" />
          <h1 className="text-xl font-bold text-white">Driver Dashboard</h1>
          <p className="text-xs text-slate-400">
            Sign in to view your saved charging stations, synced EV vehicles, and community
            reports.
          </p>
          <Link
            href="/auth/login"
            className="inline-flex rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950"
          >
            Sign In / Use Demo Account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <LayoutDashboard className="h-6 w-6 text-emerald-400" />
            Welcome, {user.fullName}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {user.email} • Role:{" "}
            <span className="uppercase font-semibold text-emerald-300">{user.role}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {user.role === "operator" && (
            <Link
              href="/operator"
              className="rounded-xl border border-cyan-500/30 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200"
            >
              Operator Portal
            </Link>
          )}
          {user.role === "admin" && (
            <Link
              href="/admin"
              className="rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1"
            >
              <Shield className="h-3.5 w-3.5" /> Admin Console
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs text-slate-300 hover:bg-white/10"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active EV Profile</span>
            <Car className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="text-base font-bold text-white">
            {activeVehicle.make} {activeVehicle.model}
          </div>
          <div className="text-xs text-slate-400">
            {activeVehicle.batteryCapacityKwh} kWh • {activeVehicle.supportedConnectors.join(", ")}
          </div>
          <Link href="/vehicles" className="inline-block text-xs text-cyan-400 hover:underline pt-1">
            Change EV ({savedVehicles.length} saved) →
          </Link>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Saved Stations</span>
            <Bookmark className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white">{saved.length}</div>
          <Link href="/saved" className="inline-block text-xs text-emerald-400 hover:underline pt-1">
            View bookmarks →
          </Link>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Submitted Reports</span>
            <Flag className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-white">{reports.length}</div>
          <span className="text-xs text-slate-400">
            Community accuracy contributions
          </span>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Saved Stations</h2>
          {saved.length === 0 ? (
            <p className="text-xs text-slate-400">
              No saved stations yet.{" "}
              <Link href="/map" className="text-cyan-400 underline">
                Explore the map
              </Link>
              .
            </p>
          ) : (
            <div className="space-y-2">
              {saved.map((item) => (
                <Link
                  key={item.id}
                  href={`/stations/${item.station.id}`}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs hover:border-emerald-400/40"
                >
                  <div>
                    <div className="font-semibold text-white">{item.station.name}</div>
                    <div className="text-slate-400 flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> {item.station.city}
                    </div>
                  </div>
                  <span className="text-cyan-400">View →</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Your Accuracy Reports</h2>
          {reports.length === 0 ? (
            <p className="text-xs text-slate-400">
              No reports submitted yet. You can report wrong locations, tariffs, or broken
              chargers from any station panel.
            </p>
          ) : (
            <div className="space-y-2">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{rep.stationName}</span>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase text-cyan-300">
                      {rep.status}
                    </span>
                  </div>
                  <p className="text-slate-400">{rep.description}</p>
                  <div className="text-[10px] text-slate-500">
                    {rep.reportType} • {formatRelativeTime(rep.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
