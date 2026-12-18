import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { computeDrivingRoute } from "@/lib/routing";
import { listStations } from "@/lib/stations-repo";
import { distanceToPolylineKm } from "@/lib/geo";
import { estimateChargingTime, findCompatibleConnectors } from "@/lib/allocator";
import { PAKISTAN_EV_CATALOG } from "@/data/pakistan-vehicles";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";

const RoutePlanSchema = z.object({
  origin: z.object({ lat: z.number(), lng: z.number(), label: z.string().optional() }),
  destination: z.object({ lat: z.number(), lng: z.number(), label: z.string().optional() }),
  maxCorridorKm: z.number().min(1).max(50).default(15),
  vehicle: z
    .object({
      make: z.string(),
      model: z.string(),
      batteryCapacityKwh: z.number().positive(),
      supportedConnectors: z.array(
        z.enum(["CCS2", "TYPE_2", "CHADEMO", "GBT_DC", "GBT_AC", "CCS1", "TYPE_1"])
      ),
      maxAcKw: z.number().min(0),
      maxDcKw: z.number().min(0),
      currentSocPct: z.number().min(0).max(100),
      targetSocPct: z.number().min(1).max(100),
    })
    .optional(),
});

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(`route:${getClientIdentifier(request)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  try {
    const body = await request.json();
    const parsed = RoutePlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid route payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { origin, destination, maxCorridorKm } = parsed.data;
    const vehicle = parsed.data.vehicle
      ? { id: "route-ev", isCatalog: false, ...parsed.data.vehicle }
      : PAKISTAN_EV_CATALOG[0];

    const route = await computeDrivingRoute(origin, destination);
    const allStations = await listStations();

    const corridorStops = allStations
      .map((station) => {
        const corridorDistanceKm = Number(
          distanceToPolylineKm(station.latitude, station.longitude, route.polyline).toFixed(2)
        );
        const compatibleConnectors = findCompatibleConnectors(station, vehicle);
        const isCompatible = compatibleConnectors.length > 0;
        const bestConn = [...compatibleConnectors].sort(
          (a, b) => b.maxPowerKw - a.maxPowerKw
        )[0];
        const chargeEst = bestConn ? estimateChargingTime(vehicle, bestConn) : null;
        return {
          station,
          corridorDistanceKm,
          isCompatible,
          compatibleConnectors,
          estimatedChargeMinutes: chargeEst?.minutes ?? null,
          chargeTimeBasis: chargeEst?.basis ?? "Incompatible connector",
        };
      })
      .filter((s) => s.corridorDistanceKm <= maxCorridorKm)
      .sort((a, b) => {
        if (a.isCompatible !== b.isCompatible) return a.isCompatible ? -1 : 1;
        return a.corridorDistanceKm - b.corridorDistanceKm;
      });

    return NextResponse.json({
      route,
      corridorStops,
      maxCorridorKm,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Route planning failed" },
      { status: 500 }
    );
  }
}
