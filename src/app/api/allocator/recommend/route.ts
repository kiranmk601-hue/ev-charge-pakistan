import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { allocateStations } from "@/lib/allocator";
import { listStations } from "@/lib/stations-repo";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { PAKISTAN_EV_CATALOG } from "@/data/pakistan-vehicles";
import { ConnectorType, CurrentType } from "@/types/ev";

const RecommendSchema = z.object({
  origin: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  mode: z.enum(["nearest", "fastest", "best_overall"]).default("best_overall"),
  includeIncompatible: z.boolean().optional().default(false),
  radiusKm: z.union([z.number().positive(), z.literal("all")]).optional().default("all"),
  vehicle: z
    .object({
      id: z.string().optional(),
      make: z.string().default("BYD"),
      model: z.string().default("Atto 3"),
      batteryCapacityKwh: z.number().positive().default(49.92),
      supportedConnectors: z
        .array(
          z.enum(["CCS2", "TYPE_2", "CHADEMO", "GBT_DC", "GBT_AC", "CCS1", "TYPE_1"])
        )
        .min(1)
        .default(["CCS2", "TYPE_2"]),
      maxAcKw: z.number().min(0).default(7),
      maxDcKw: z.number().min(0).default(70),
      currentSocPct: z.number().min(0).max(100).default(20),
      targetSocPct: z.number().min(1).max(100).default(80),
    })
    .optional(),
  filters: z
    .object({
      city: z.string().optional(),
      connectors: z
        .array(
          z.enum(["CCS2", "TYPE_2", "CHADEMO", "GBT_DC", "GBT_AC", "CCS1", "TYPE_1"])
        )
        .optional(),
      currentType: z.enum(["ALL", "AC", "DC"]).optional(),
      minPowerKw: z.number().optional(),
      availableOnly: z.boolean().optional(),
      open247Only: z.boolean().optional(),
      verifiedOnly: z.boolean().optional(),
    })
    .optional(),
});

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(`recommend:${getClientIdentifier(request)}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many allocation requests. Please wait a moment." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = RecommendSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { origin, mode, includeIncompatible, radiusKm, filters } = parsed.data;
    const v = parsed.data.vehicle ?? PAKISTAN_EV_CATALOG[0];

    const stations = await listStations({
      lat: origin.lat,
      lng: origin.lng,
      radiusKm,
      city: filters?.city,
      connectors: filters?.connectors as ConnectorType[] | undefined,
      currentType: filters?.currentType as "ALL" | CurrentType | undefined,
      minPowerKw: filters?.minPowerKw,
      availableOnly: filters?.availableOnly,
      open247Only: filters?.open247Only,
      verifiedOnly: filters?.verifiedOnly,
    });

    const result = await allocateStations({
      origin,
      stations,
      vehicle: {
        id: v.id ?? "custom-ev",
        isCatalog: false,
        make: v.make,
        model: v.model,
        batteryCapacityKwh: v.batteryCapacityKwh,
        supportedConnectors: v.supportedConnectors,
        maxAcKw: v.maxAcKw,
        maxDcKw: v.maxDcKw,
        currentSocPct: v.currentSocPct,
        targetSocPct: v.targetSocPct,
      },
      mode,
      includeIncompatible,
      limit: 10,
    });

    return NextResponse.json({
      mode,
      totalCandidateStations: stations.length,
      recommendations: result.recommendations,
      routingWarning: result.routingWarning,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Recommendation failed" },
      { status: 500 }
    );
  }
}
