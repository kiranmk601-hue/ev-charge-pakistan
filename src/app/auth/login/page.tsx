"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, Zap } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loginWith = async (targetEmail: string, targetPassword: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const json = (await res.json()) as {
        user?: { role: string };
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Login failed");
        return;
      }
      if (json.user?.role === "admin") router.push("/admin");
      else if (json.user?.role === "operator") router.push("/operator");
      else router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1.5">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold text-white">Sign In to EV Charge Pakistan</h1>
          <p className="text-xs text-slate-400">
            Access your saved stations, vehicle garage, operator portal, or admin console.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loginWith(email, password);
          }}
          className="space-y-4 text-xs"
        >
          <label className="block space-y-1.5">
            <span className="text-slate-300">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2.5 text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-slate-300">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2.5 text-white"
            />
          </label>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        {/* Student Evaluation Quick Demo Accounts */}
        <div className="border-t border-white/10 pt-4 space-y-2">
          <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
            <Zap className="h-3 w-3 text-cyan-400" /> Local Demo Accounts (No Paid Auth Required)
          </div>
          <div className="grid grid-cols-3 gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => loginWith("driver@evcharge.pk", "Driver@123")}
              className="rounded-lg border border-white/10 bg-white/5 py-1.5 text-slate-200 hover:bg-white/10"
            >
              Driver Demo
            </button>
            <button
              type="button"
              onClick={() => loginWith("operator@evcharge.pk", "Operator@123")}
              className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 py-1.5 text-cyan-200 hover:bg-cyan-500/20"
            >
              Operator Demo
            </button>
            <button
              type="button"
              onClick={() => loginWith("admin@evcharge.pk", "Admin@123")}
              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 py-1.5 text-emerald-200 hover:bg-emerald-500/20"
            >
              Admin Demo
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-slate-400">
          New driver?{" "}
          <Link href="/auth/register" className="text-cyan-400 hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
