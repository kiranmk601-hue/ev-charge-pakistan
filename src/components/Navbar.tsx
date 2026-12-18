"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  Car,
  Compass,
  Info,
  LayoutDashboard,
  MapPin,
  Menu,
  MessageSquare,
  Route,
  ShieldCheck,
  UserCheck,
  X,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useVehicle } from "@/components/VehicleContext";

interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: "driver" | "operator" | "admin";
}

const NAV_LINKS = [
  { href: "/map", label: "Map", icon: MapPin },
  { href: "/route-planner", label: "Route", icon: Route },
  { href: "/vehicles", label: "Garage & EVs", icon: Car },
  { href: "/community", label: "Community", icon: MessageSquare },
  { href: "/saved", label: "Saved", icon: Bookmark },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/operator", label: "Partner", icon: Compass },
  { href: "/admin", label: "Admin", icon: ShieldCheck },
  { href: "/about", label: "About", icon: Info },
];

export function Navbar() {
  const pathname = usePathname();
  const { activeVehicle } = useVehicle();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d: { user?: AuthUser | null }) => setUser(d.user ?? null))
      .catch(() => {});
  }, [pathname]);

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0b0c0e]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-5">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d4ff3a] text-[#0b0c0e] shadow-lg shadow-[#d4ff3a]/20 transition-transform group-hover:scale-105">
              <Zap className="h-5 w-5 fill-current" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-tight text-white leading-none">
                EV CHARGE <span className="text-[#d4ff3a]">PK</span>
              </div>
              <div className="text-[10px] font-medium tracking-wider text-zinc-400 uppercase mt-0.5">
                Smart Allocator
              </div>
            </div>
          </Link>

          <nav className="hidden xl:flex items-center gap-1">
            {NAV_LINKS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "bg-[#d4ff3a] text-[#0b0c0e]"
                      : "text-zinc-300 hover:bg-white/5 hover:text-white"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/vehicles"
            className="hidden sm:flex items-center gap-2 rounded-full border border-white/10 bg-[#14161a] px-3 py-1.5 text-xs text-zinc-200 hover:border-[#d4ff3a]/50 transition-colors"
            title="Active EV Profile"
          >
            <Car className="h-3.5 w-3.5 text-[#d4ff3a]" />
            <span className="font-semibold">
              {activeVehicle.make} {activeVehicle.model}
            </span>
            <span className="text-[#d4ff3a] font-mono text-[11px]">
              {activeVehicle.currentSocPct}%→{activeVehicle.targetSocPct}%
            </span>
          </Link>

          {user ? (
            <Link
              href="/dashboard"
              className="hidden sm:flex items-center gap-1.5 rounded-full border border-white/10 bg-[#14161a] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#d4ff3a]" />
              <span className="max-w-[110px] truncate">{user.fullName}</span>
              <span className="rounded-full bg-[#d4ff3a]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#d4ff3a]">
                {user.role}
              </span>
            </Link>
          ) : (
            <Link
              href="/auth/login"
              className="hidden sm:inline-flex items-center rounded-full bg-[#d4ff3a] px-4 py-1.5 text-xs font-bold text-[#0b0c0e] hover:bg-[#e2ff6e] transition-colors"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="xl:hidden rounded-xl border border-white/10 p-2 text-zinc-300 hover:bg-white/10"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="xl:hidden border-t border-white/10 bg-[#14161a] px-4 py-3 space-y-1.5">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold",
                  active
                    ? "bg-[#d4ff3a] text-[#0b0c0e]"
                    : "text-zinc-300 hover:bg-white/5"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          <div className="pt-2 border-t border-white/10 flex items-center justify-between">
            <span className="text-xs text-zinc-400">
              EV: {activeVehicle.make} {activeVehicle.model}
            </span>
            <Link
              href={user ? "/dashboard" : "/auth/login"}
              onClick={() => setMobileOpen(false)}
              className="rounded-full bg-[#d4ff3a] px-3.5 py-1.5 text-xs font-bold text-[#0b0c0e]"
            >
              {user ? `${user.fullName} (${user.role})` : "Sign In"}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
