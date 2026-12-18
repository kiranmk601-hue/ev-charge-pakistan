import { computeRouteMatrix, LatLng } from "@/lib/routing";
import { haversineKm } from "@/lib/geo";
import { isDataStale } from "@/lib/utils";
import {
  AllocationMode,
  ChargingStation,
  ConnectorInfo,
  RecommendedStation,
  ScoreBreakdown,
  VehicleProfile,
} from "@/types/ev";

export function findCompatibleConnectors(
  station: ChargingStation,
  vehicle: VehicleProfile
): ConnectorInfo[] {
  return station.connectors.filter((c) => {
    if (!vehicle.supportedConnectors.includes(c.connectorType)) return false;
    if (c.currentType === "DC" && vehicle.maxDcKw <= 0) return false;
    if (c.currentType === "AC" && vehicle.maxAcKw <= 0) return false;
    return true;
  });
}

export function estimateChargingTime(
  vehicle: VehicleProfile,
  connector: ConnectorInfo
): { minutes: number; energyKwh: number; basis: string } {
  const deltaPct = Math.max(0, vehicle.targetSocPct - vehicle.currentSocPct);
  const energyKwh = Number(((deltaPct / 100) * vehicle.batteryCapacityKwh).toFixed(2));
  if (energyKwh <= 0) {
    return {
      minutes: 0,
      energyKwh: 0,
      basis: "Estimated from vehicle profile (target SoC already reached)",
    };
  }

  const vehicleLimitKw =
    connector.currentType === "DC" ? vehicle.maxDcKw : vehicle.maxAcKw;
  const effectiveKw = Math.max(1, Math.min(connector.maxPowerKw, vehicleLimitKw));

  // Account for realistic DC taper above 80% SoC and ~8% AC/DC conversion overhead
  const taperMultiplier =
    connector.currentType === "DC" && vehicle.targetSocPct > 80 ? 1.18 : 1.08;
  const minutes = Math.max(
    1,
    Math.round((energyKwh / effectiveKw) * 60 * taperMultiplier)
  );

  return {
    minutes,
    energyKwh,
    basis: `Estimated from vehicle profile (${effectiveKw} kW effective limit, ${vehicle.currentSocPct}% -> ${vehicle.targetSocPct}%)`,
  };
}

function getAvailabilityScore(connectors: ConnectorInfo[]): {
  score: number;
  label: string;
} {
  if (connectors.some((c) => c.status === "AVAILABLE")) {
    return { score: 1.0, label: "Live connector available" };
  }
  if (connectors.some((c) => c.status === "UNKNOWN")) {
    return { score: 0.55, label: "Live status unavailable (static/community listing)" };
  }
  if (connectors.some((c) => c.status === "OCCUPIED" || c.status === "CHARGING")) {
    return { score: 0.2, label: "Connectors currently occupied/charging" };
  }
  return { score: 0.0, label: "Connectors reported out of service" };
}

export async function allocateStations(options: {
  origin: LatLng;
  stations: ChargingStation[];
  vehicle: VehicleProfile;
  mode: AllocationMode;
  includeIncompatible?: boolean;
  limit?: number;
}): Promise<{
  recommendations: RecommendedStation[];
  routingWarning?: string;
}> {
  const {
    origin,
    stations,
    vehicle,
    mode,
    includeIncompatible = false,
    limit = 10,
  } = options;

  // Pre-sort by straight-line distance + compatibility so matrix calls stay bounded (<= 20)
  const enriched = stations
    .map((station) => {
      const compatibleConnectors = findCompatibleConnectors(station, vehicle);
      const isCompatible = compatibleConnectors.length > 0;
      const straightKm = haversineKm(
        origin.lat,
        origin.lng,
        station.latitude,
        station.longitude
      );
      return { station, compatibleConnectors, isCompatible, straightKm };
    })
    .filter((item) => includeIncompatible || item.isCompatible)
    .sort((a, b) => {
      if (a.isCompatible !== b.isCompatible) return a.isCompatible ? -1 : 1;
      return a.straightKm - b.straightKm;
    })
    .slice(0, 18);

  if (enriched.length === 0) {
    return { recommendations: [] };
  }

  const matrix = await computeRouteMatrix(
    origin,
    enriched.map((e) => ({ lat: e.station.latitude, lng: e.station.longitude }))
  );

  const weights =
    mode === "nearest"
      ? {
          distance: 0.45,
          travelTime: 0.30,
          availability: 0.12,
          power: 0.03,
          compatibility: 0.05,
          price: 0.01,
          hours: 0.02,
          reliability: 0.02,
        }
      : mode === "fastest"
        ? {
            distance: 0.10,
            travelTime: 0.22,
            availability: 0.20,
            power: 0.35,
            compatibility: 0.05,
            price: 0.01,
            hours: 0.03,
            reliability: 0.04,
          }
        : {
            distance: 0.22,
            travelTime: 0.20,
            availability: 0.18,
            power: 0.16,
            compatibility: 0.08,
            price: 0.04,
            hours: 0.05,
            reliability: 0.07,
          };

  const maxDistKm = Math.max(
    10,
    ...matrix.entries.map((e) => e.distanceKm)
  );
  const maxDurMin = Math.max(
    15,
    ...matrix.entries.map((e) => e.durationMin)
  );

  const scored: RecommendedStation[] = enriched.map((item, idx) => {
    const route = matrix.entries[idx];
    const activePool = item.isCompatible
      ? item.compatibleConnectors
      : item.station.connectors;

    // Select fastest compatible non-broken connector
    const sortedConns = [...activePool].sort((a, b) => {
      const aBroken = a.status === "OUT_OF_SERVICE" ? 1 : 0;
      const bBroken = b.status === "OUT_OF_SERVICE" ? 1 : 0;
      if (aBroken !== bBroken) return aBroken - bBroken;
      return b.maxPowerKw - a.maxPowerKw;
    });
    const bestConnector = sortedConns[0];
    const bestPower = bestConnector
      ? Math.min(
          bestConnector.maxPowerKw,
          bestConnector.currentType === "DC" ? vehicle.maxDcKw || bestConnector.maxPowerKw : vehicle.maxAcKw
        )
      : 0;

    const chargeEst =
      item.isCompatible && bestConnector
        ? estimateChargingTime(vehicle, bestConnector)
        : null;

    const distanceScore = Math.max(0, 1 - route.distanceKm / maxDistKm);
    const travelTimeScore = Math.max(0, 1 - route.durationMin / maxDurMin);
    const avail = getAvailabilityScore(activePool);
    const powerScore = Math.min(1, bestPower / 150);
    const compatibilityScore = item.isCompatible ? 1 : 0;

    const verifiedPrice = item.station.pricing?.find(
      (p) => p.isVerified && p.pricePerKwh !== null
    );
    const priceScore = verifiedPrice
      ? Math.max(0, Math.min(1, 1 - (verifiedPrice.pricePerKwh! - 80) / 140))
      : 0.5; // Neutral when price is unverified (never penalized/fabricated)

    const hoursScore = item.station.is247 ? 1 : 0.65;
    const stale = isDataStale(item.station.lastSyncedAt, 24 * 60);
    const reliabilityFreshnessScore = Math.max(
      0,
      Math.min(
        1,
        item.station.reliabilityScore * (stale ? 0.75 : 1) +
          (item.station.verificationStatus === "verified" ? 0.1 : 0)
      )
    );

    const totalScore = Number(
      (
        (distanceScore * weights.distance +
          travelTimeScore * weights.travelTime +
          avail.score * weights.availability +
          powerScore * weights.power +
          compatibilityScore * weights.compatibility +
          priceScore * weights.price +
          hoursScore * weights.hours +
          reliabilityFreshnessScore * weights.reliability) *
        100
      ).toFixed(1)
    );

    const reasons: string[] = [];
    if (route.distanceKm <= 10) reasons.push(`${route.distanceKm} km away (${route.durationMin} min drive)`);
    if (item.isCompatible) reasons.push(`Compatible with ${vehicle.make} ${vehicle.model} (${bestPower} kW)`);
    if (item.station.is247) reasons.push("Open 24/7");
    if (item.station.verificationStatus === "verified") reasons.push("Verified station metadata");

    const warnings: string[] = [];
    if (!item.isCompatible) {
      warnings.push(`Incompatible with ${vehicle.make} ${vehicle.model} connectors/power`);
    }
    if (!item.station.liveStatusSupported) {
      warnings.push("Live status unavailable (static/community data)");
    } else if (avail.score <= 0.2) {
      warnings.push(avail.label);
    }
    if (!verifiedPrice) {
      warnings.push("Tariff unverified by operator");
    }

    const scoreBreakdown: ScoreBreakdown = {
      distanceScore: Number((distanceScore * 100).toFixed(0)),
      travelTimeScore: Number((travelTimeScore * 100).toFixed(0)),
      availabilityScore: Number((avail.score * 100).toFixed(0)),
      powerScore: Number((powerScore * 100).toFixed(0)),
      compatibilityScore: compatibilityScore * 100,
      priceScore: Number((priceScore * 100).toFixed(0)),
      hoursScore: Number((hoursScore * 100).toFixed(0)),
      reliabilityFreshnessScore: Number((reliabilityFreshnessScore * 100).toFixed(0)),
      totalScore,
    };

    return {
      station: item.station,
      rank: 0,
      mode,
      compatibleConnectors: item.compatibleConnectors,
      isCompatible: item.isCompatible,
      drivingDistanceKm: route.distanceKm,
      drivingDurationMin: route.durationMin,
      routeSource: route.source,
      estimatedChargeMinutes: chargeEst?.minutes ?? null,
      estimatedEnergyKwh: chargeEst?.energyKwh ?? null,
      chargeTimeBasis:
        chargeEst?.basis ?? "No compatible connector for selected EV profile",
      bestChargerKw: bestPower,
      scoreBreakdown,
      recommendationReasons: reasons,
      warnings,
    };
  });

  scored.sort((a, b) => {
    if (a.isCompatible !== b.isCompatible) return a.isCompatible ? -1 : 1;
    if (mode === "nearest") {
      return a.drivingDistanceKm - b.drivingDistanceKm;
    }
    if (mode === "fastest") {
      const aTotal = a.drivingDurationMin + (a.estimatedChargeMinutes ?? 999);
      const bTotal = b.drivingDurationMin + (b.estimatedChargeMinutes ?? 999);
      return aTotal - bTotal;
    }
    return b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore;
  });

  const ranked = scored.slice(0, limit).map((item, i) => ({
    ...item,
    rank: i + 1,
  }));

  return {
    recommendations: ranked,
    routingWarning: matrix.warning,
  };
}
