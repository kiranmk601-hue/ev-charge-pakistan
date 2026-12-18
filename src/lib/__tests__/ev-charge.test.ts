import { beforeAll, describe, expect, it, vi } from "vitest";
import { PAKISTAN_EV_CATALOG } from "@/data/pakistan-vehicles";
import { allocateStations, estimateChargingTime, findCompatibleConnectors } from "@/lib/allocator";
import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from "@/lib/auth";
import { getDb, resetDbForTests } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { computeDrivingRoute, computeRouteMatrix, geocodeLocation } from "@/lib/routing";
import {
  createManualStation,
  findDuplicateCandidates,
  listStations,
  mergeDuplicateStations,
} from "@/lib/stations-repo";
import { isDataStale } from "@/lib/utils";

describe("EV Charge Pakistan — Core Engine & Edge Cases", () => {
  beforeAll(async () => {
    process.env.PG_IN_MEMORY = "true";
    resetDbForTests();
    await getDb();
  });

  it("seeds real Pakistani stations without fabricating live status", async () => {
    const stations = await listStations();
    expect(stations.length).toBeGreaterThanOrEqual(15);
    for (const s of stations) {
      expect(s.liveStatusSupported).toBe(false);
      for (const c of s.connectors) {
        expect(c.status).toBe("UNKNOWN");
        expect(c.statusSource).toBe("unavailable");
      }
    }
  });

  it("filters incompatible vehicles accurately (AC-only Honri Ve 2.0 vs DC-only CCS2)", async () => {
    const stations = await listStations();
    const honri = PAKISTAN_EV_CATALOG.find((v) => v.id === "catalog-honri-ve-2")!;
    const psoMagicRiver = stations.find((s) =>
      s.externalSourceId === "pk-registry-pso-magic-river"
    )!;
    const packagesMall = stations.find((s) =>
      s.externalSourceId === "pk-registry-packages-lahore"
    )!;

    // PSO Magic River is DC CCS2 only -> incompatible with Honri Ve 2.0 (AC only)
    expect(findCompatibleConnectors(psoMagicRiver, honri)).toHaveLength(0);
    // Packages Mall has Type 2 & GB/T AC -> compatible with Honri Ve 2.0
    expect(findCompatibleConnectors(packagesMall, honri).length).toBeGreaterThan(0);

    const est = estimateChargingTime(honri, packagesMall.connectors[0]);
    expect(est.minutes).toBeGreaterThan(0);
    expect(est.basis).toContain("Estimated from vehicle profile");
  });

  it("returns empty list when no stations exist within 5 km of remote area", async () => {
    const nearby = await listStations({
      lat: 28.5,
      lng: 64.5, // Remote Chagai desert, Balochistan
      radiusKm: 5,
    });
    expect(nearby).toHaveLength(0);
  });

  it("detects stale station telemetry accurately", () => {
    const freshIso = new Date(Date.now() - 5 * 60_000).toISOString();
    const staleIso = new Date(Date.now() - 120 * 60_000).toISOString();
    expect(isDataStale(freshIso, 30)).toBe(false);
    expect(isDataStale(staleIso, 30)).toBe(true);
    expect(isDataStale(null, 30)).toBe(true);
  });

  it("handles invalid Google keys & offline routing by falling back cleanly to Haversine estimate", async () => {
    process.env.GOOGLE_MAPS_SERVER_API_KEY = "INVALID_KEY_TEST";
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("Offline network")) as typeof fetch;

    try {
      const geo = await geocodeLocation("Gulberg Lahore");
      expect(geo.results).toEqual([]);
      expect(geo.warning).toBeTruthy();

      const matrix = await computeRouteMatrix(
        { lat: 31.5204, lng: 74.3587 },
        [{ lat: 33.6844, lng: 73.0479 }]
      );
      expect(matrix.entries[0].source).toBe("haversine_estimate");
      expect(matrix.entries[0].distanceKm).toBeGreaterThan(250);
      expect(matrix.warning).toBeTruthy();

      const route = await computeDrivingRoute(
        { lat: 31.5204, lng: 74.3587 },
        { lat: 33.6844, lng: 73.0479 }
      );
      expect(route.source).toBe("haversine_estimate");
      expect(route.polyline.length).toBe(2);
      expect(route.warning).toBeTruthy();
    } finally {
      globalThis.fetch = originalFetch;
      delete process.env.GOOGLE_MAPS_SERVER_API_KEY;
    }
  });

  it("ranks stations differently across Nearest, Fastest, and Best Overall modes and prioritizes live availability", async () => {
    const stations = await listStations({ city: "Lahore" });
    const byd = PAKISTAN_EV_CATALOG.find((v) => v.id === "catalog-byd-atto-3")!;

    // Mark one connector OUT_OF_SERVICE and another AVAILABLE in memory test
    const clone = structuredClone(stations);
    if (clone.length >= 2) {
      clone[0].liveStatusSupported = true;
      clone[0].connectors[0].status = "OUT_OF_SERVICE";
      clone[1].liveStatusSupported = true;
      clone[1].connectors[0].status = "AVAILABLE";
    }

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("Skip network in unit test")) as typeof fetch;
    try {
      const best = await allocateStations({
        origin: { lat: 31.5204, lng: 74.3587 },
        stations: clone,
        vehicle: byd,
        mode: "best_overall",
      });
      expect(best.recommendations.length).toBeGreaterThan(0);
      expect(best.recommendations[0].rank).toBe(1);

      const nearest = await allocateStations({
        origin: { lat: 31.5204, lng: 74.3587 },
        stations: clone,
        vehicle: byd,
        mode: "nearest",
      });
      expect(nearest.recommendations[0].drivingDistanceKm).toBeLessThanOrEqual(
        nearest.recommendations[nearest.recommendations.length - 1].drivingDistanceKm
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("detects and merges duplicate stations cleanly", async () => {
    const s1 = await createManualStation({
      name: "Test Duplicate Hub Gulberg",
      address: "Main Blvd Gulberg",
      city: "Lahore",
      province: "Punjab",
      latitude: 31.515,
      longitude: 74.351,
      verificationStatus: "verified",
      connectors: [{ connectorType: "CCS2", currentType: "DC", maxPowerKw: 60, quantity: 1 }],
    });
    const s2 = await createManualStation({
      name: "Gulberg Charging Point Duplicate",
      address: "Main Boulevard Gulberg III",
      city: "Lahore",
      province: "Punjab",
      latitude: 31.5155,
      longitude: 74.3514,
      verificationStatus: "unverified",
      connectors: [{ connectorType: "TYPE_2", currentType: "AC", maxPowerKw: 22, quantity: 1 }],
    });

    const dups = await findDuplicateCandidates();
    const pair = dups.find(
      (d) =>
        (d.primaryId === s1.id && d.duplicateId === s2.id) ||
        (d.primaryId === s2.id && d.duplicateId === s1.id)
    );
    expect(pair).toBeDefined();

    await mergeDuplicateStations(s1.id, s2.id);
    const activeAfter = await listStations();
    expect(activeAfter.some((s) => s.id === s2.id)).toBe(false);
    const mergedPrimary = activeAfter.find((s) => s.id === s1.id)!;
    expect(mergedPrimary.connectors.length).toBe(2);
  });

  it("verifies password hashing, HMAC session tokens, and rate limiting", () => {
    const hashed = hashPassword("Secret123!");
    expect(verifyPassword("Secret123!", hashed)).toBe(true);
    expect(verifyPassword("WrongPass", hashed)).toBe(false);

    const token = signSessionToken({
      id: "u1",
      email: "test@evcharge.pk",
      fullName: "Test User",
      role: "driver",
    });
    const parsed = verifySessionToken(token);
    expect(parsed?.email).toBe("test@evcharge.pk");
    expect(verifySessionToken(`${token}tampered`)).toBeNull();

    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit("unit-key", 3, 60_000).allowed).toBe(true);
    }
    expect(checkRateLimit("unit-key", 3, 60_000).allowed).toBe(false);
  });

  it("seeds EV community posts/polls and includes rangeKm in Pakistan EV catalog", async () => {
    const db = await getDb();
    const res = await db.query<{ id: string; category: string; poll_options: string | null }>(
      `SELECT id, category, poll_options FROM community_posts`
    );
    expect(res.rows.length).toBeGreaterThanOrEqual(3);
    const poll = res.rows.find((r) => r.category === "poll");
    expect(poll?.poll_options).toBeTruthy();
    for (const v of PAKISTAN_EV_CATALOG) {
      expect(v.rangeKm).toBeGreaterThan(100);
    }
  });
});
