import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Calculator,
  Compass,
  MapPin,
  MessageSquare,
  Route,
  Search,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { listStations } from "@/lib/stations-repo";
import { PAKISTAN_CITIES } from "@/data/pakistan-cities";
import { HomeYourCarCard } from "@/components/HomeYourCarCard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const stations = await listStations();
  const citiesCovered = new Set(stations.map((s) => s.city)).size;
  const dcCount = stations.filter((s) =>
    s.connectors.some((c) => c.currentType === "DC")
  ).length;
  const liveCount = stations.filter((s) => s.liveStatusSupported).length;
  const previewStations = stations.slice(0, 4);

  return (
    <div className="flex flex-col">
      {/* Hero Section — Carbon + Volt-Lime */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-12 lg:py-20">
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#d4ff3a]/30 bg-[#d4ff3a]/10 px-3.5 py-1.5 text-xs font-semibold text-[#d4ff3a]">
                <Zap className="h-3.5 w-3.5 fill-current" />
                Assalam-o-Alaikum • Pakistan EV Mobility Platform
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.06]">
                Discover EV chargers{" "}
                <span className="text-[#d4ff3a]">across Pakistan.</span>
              </h1>

              <p className="text-base sm:text-lg text-zinc-300 max-w-2xl leading-relaxed">
                Find compatible AC/DC chargers, plan motorway trips around your EV&apos;s
                remaining battery, check live route weather, and connect with Pakistan&apos;s EV
                community — with zero fabricated status data.
              </p>

              {/* Quick Search Bar (PlugPK-style Volt-Lime bolt CTA) */}
              <form
                action="/map"
                method="GET"
                className="flex items-center gap-2 max-w-xl rounded-full border border-white/15 bg-[#14161a] p-1.5 pl-4 shadow-xl"
              >
                <Search className="h-4 w-4 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  name="q"
                  placeholder="Search a city, motorway rest area, or charger..."
                  className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#d4ff3a] px-4 py-2.5 text-xs font-extrabold text-[#0b0c0e] hover:bg-[#e2ff6e] transition-colors"
                >
                  <Zap className="h-3.5 w-3.5 fill-current" /> Find Chargers
                </button>
              </form>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  href="/map"
                  className="inline-flex items-center gap-2 rounded-full bg-[#d4ff3a] px-5 py-2.5 text-xs font-extrabold text-[#0b0c0e] hover:bg-[#e2ff6e] transition-colors"
                >
                  <MapPin className="h-4 w-4" />
                  Open Interactive Map
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/route-planner"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#14161a] px-5 py-2.5 text-xs font-semibold text-white hover:border-[#d4ff3a]/50 transition-colors"
                >
                  <Route className="h-4 w-4 text-[#d4ff3a]" />
                  Range Route Planner
                </Link>
                <Link
                  href="/community"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#14161a] px-5 py-2.5 text-xs font-semibold text-white hover:border-[#d4ff3a]/50 transition-colors"
                >
                  <MessageSquare className="h-4 w-4 text-[#d4ff3a]" />
                  EV Community
                </Link>
              </div>
            </div>

            {/* Right Column: Your Car Card + Network Snapshot */}
            <div className="lg:col-span-5 space-y-4">
              <HomeYourCarCard />

              <div className="glass-panel rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Verified Network Snapshot
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d4ff3a]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#d4ff3a]">
                    <Activity className="h-3 w-3" /> Real Data Only
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
                    <div className="text-xl font-extrabold text-white">{stations.length}</div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">Hubs</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
                    <div className="text-xl font-extrabold text-[#d4ff3a]">{dcCount}</div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">DC Fast</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
                    <div className="text-xl font-extrabold text-white">{citiesCovered}</div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">Cities</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#181a1f] p-3">
                    <div className="text-xl font-extrabold text-zinc-200">{liveCount}</div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">Live OCPI</div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#ff5a1f]/30 bg-[#ff5a1f]/10 p-3 text-[11px] text-orange-200 leading-relaxed">
                  <strong>Transparency Pledge:</strong> Stations without an OCPI/OCPP live feed show{" "}
                  <em>&ldquo;Live status unavailable&rdquo;</em> rather than guessed availability.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Chargers Highlight + Popular Motorway Corridors */}
      <section className="mx-auto max-w-[1400px] w-full px-4 sm:px-6 py-12 space-y-10">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-white">Featured Charging Hubs</h2>
            <Link href="/map" className="text-xs font-semibold text-[#d4ff3a] hover:underline">
              See all on map →
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {previewStations.map((st) => {
              const maxKw = Math.max(0, ...st.connectors.map((c) => c.maxPowerKw));
              return (
                <Link
                  key={st.id}
                  href={`/stations/${st.id}`}
                  className="glass-panel rounded-3xl p-4 space-y-2.5 hover:border-[#d4ff3a]/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-[#d4ff3a] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0b0c0e]">
                      ⚡ {maxKw} kW
                    </span>
                    <span className="text-[11px] text-zinc-400">{st.city}</span>
                  </div>
                  <div className="text-sm font-bold text-white line-clamp-1">{st.name}</div>
                  <div className="text-xs text-zinc-400 line-clamp-1">{st.address}</div>
                  <div className="text-[11px] text-zinc-500 pt-1 border-t border-white/5">
                    {st.liveStatusSupported ? "Live telemetry" : "Static / Verified Registry"}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Popular Routes + Capability Cards */}
        <div className="grid md:grid-cols-4 gap-4">
          <Link
            href="/route-planner?from=Lahore&to=Islamabad"
            className="glass-panel rounded-3xl p-5 space-y-2 hover:border-[#d4ff3a]/50 transition-colors"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#d4ff3a]/15 text-[#d4ff3a]">
              <Route className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-white">Lahore → Islamabad (M-2)</h3>
            <p className="text-xs text-zinc-400">
              Range-aware trip plan with Bhera, Kallar Kahar, Chakri &amp; live route weather.
            </p>
          </Link>

          <Link
            href="/vehicles"
            className="glass-panel rounded-3xl p-5 space-y-2 hover:border-[#d4ff3a]/50 transition-colors"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#d4ff3a]/15 text-[#d4ff3a]">
              <Calculator className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-white">Compare EVs &amp; Fuel Savings</h3>
            <p className="text-xs text-zinc-400">
              Compare Pakistani EV models side by side and calculate monthly PKR petrol savings.
            </p>
          </Link>

          <Link
            href="/community"
            className="glass-panel rounded-3xl p-5 space-y-2 hover:border-[#d4ff3a]/50 transition-colors"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#d4ff3a]/15 text-[#d4ff3a]">
              <MessageSquare className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-white">EV Community &amp; Services</h3>
            <p className="text-xs text-zinc-400">
              Driver Q&amp;A, polls, M-2 trip reports, and Pakistan EV dealership directory.
            </p>
          </Link>

          <Link
            href="/admin"
            className="glass-panel rounded-3xl p-5 space-y-2 hover:border-[#d4ff3a]/50 transition-colors"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#d4ff3a]/15 text-[#d4ff3a]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-white">Smart Allocator &amp; Adapters</h3>
            <p className="text-xs text-zinc-400">
              OSM Overpass, OCM, OCPI 2.2.1 &amp; OCPP webhooks with duplicate merge tools.
            </p>
          </Link>
        </div>

        {/* Major Cities Quick Links */}
        <div className="glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#d4ff3a]" /> Explore by Pakistani City
            </h2>
            <Link href="/map" className="text-xs font-semibold text-[#d4ff3a] hover:underline">
              View National Map →
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {PAKISTAN_CITIES.filter((c) => c.name !== "All Pakistan").map((city) => (
              <Link
                key={city.name}
                href={`/map?city=${encodeURIComponent(city.name)}`}
                className="rounded-full border border-white/10 bg-[#181a1f] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#d4ff3a] hover:text-[#d4ff3a] transition-colors"
              >
                {city.name}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
