import { NextRequest, NextResponse } from "next/server";
import { listStations } from "@/lib/stations-repo";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { ConnectorType, CurrentType } from "@/types/ev";

export async function GET(request: NextRequest) {
  const rl = checkRateLimit(`stations:${getClientIdentifier(request)}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait briefly." },
      { status: 429 }
    );
  }

  try {
    const sp = request.nextUrl.searchParams;
    const latRaw = sp.get("lat");
    const lngRaw = sp.get("lng");
    const radiusRaw = sp.get("radiusKm");
    const connectorsRaw = sp.get("connectors");
    const minKwRaw = sp.get("minKw");
    const maxKwRaw = sp.get("maxKw");
    const maxPriceRaw = sp.get("maxPricePkr");

    const lat = latRaw !== null && latRaw !== "" ? Number(latRaw) : null;
    const lng = lngRaw !== null && lngRaw !== "" ? Number(lngRaw) : null;

    const stations = await listStations({
      lat: lat !== null && !Number.isNaN(lat) ? lat : null,
      lng: lng !== null && !Number.isNaN(lng) ? lng : null,
      radiusKm:
        radiusRaw === "all" || !radiusRaw
          ? "all"
          : !Number.isNaN(Number(radiusRaw))
            ? Number(radiusRaw)
            : "all",
      city: sp.get("city") ?? undefined,
      query: sp.get("q") ?? undefined,
      connectors: connectorsRaw
        ? (connectorsRaw.split(",").filter(Boolean) as ConnectorType[])
        : undefined,
      currentType: (sp.get("currentType") as "ALL" | CurrentType) ?? "ALL",
      minPowerKw: minKwRaw ? Number(minKwRaw) : undefined,
      maxPowerKw: maxKwRaw ? Number(maxKwRaw) : undefined,
      maxPricePkr: maxPriceRaw ? Number(maxPriceRaw) : null,
      availableOnly: sp.get("availableOnly") === "true",
      open247Only: sp.get("open247") === "true",
      verifiedOnly: sp.get("verifiedOnly") === "true",
    });

    return NextResponse.json({
      stations,
      count: stations.length,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load stations" },
      { status: 500 }
    );
  }
}
