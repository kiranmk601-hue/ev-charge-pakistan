import { cacheGet, cacheSet } from "@/lib/cache";
import { haversineKm } from "@/lib/geo";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteMatrixEntry {
  distanceKm: number;
  durationMin: number;
  source: "google_routes" | "osrm" | "haversine_estimate";
}

export interface RouteStep {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
}

export interface RoutePlanResult {
  distanceKm: number;
  durationMin: number;
  polyline: Array<[number, number]>; // [lat, lng]
  steps: RouteStep[];
  source: "google_routes" | "osrm" | "haversine_estimate";
  warning?: string;
}

export interface GeocodeResult {
  displayName: string;
  lat: number;
  lng: number;
  source: "google_geocoding" | "nominatim" | "photon";
}

export async function geocodeLocation(query: string): Promise<{
  results: GeocodeResult[];
  warning?: string;
}> {
  const clean = query.trim();
  if (!clean) return { results: [] };

  const cacheKey = `geocode:${clean.toLowerCase()}`;
  const cached = await cacheGet<{ results: GeocodeResult[]; warning?: string }>(cacheKey);
  if (cached) return cached;

  let warning: string | undefined;

  // 1. Optional Google Geocoding API (Demo Key)
  const gKey = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim();
  if (gKey) {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        clean
      )}&components=country:PK&key=${encodeURIComponent(gKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
      const data = (await res.json()) as {
        status?: string;
        error_message?: string;
        results?: Array<{
          formatted_address: string;
          geometry: { location: { lat: number; lng: number } };
        }>;
      };
      if (data.status === "OK" && data.results && data.results.length > 0) {
        const out = {
          results: data.results.slice(0, 5).map((r) => ({
            displayName: r.formatted_address,
            lat: r.geometry.location.lat,
            lng: r.geometry.location.lng,
            source: "google_geocoding" as const,
          })),
        };
        await cacheSet(cacheKey, out, 3600);
        return out;
      }
      if (data.status === "OVER_QUERY_LIMIT" || data.status === "REQUEST_DENIED") {
        warning = `Google Geocoding (${data.status}): switched to free OpenStreetMap Nominatim.`;
      }
    } catch {
      warning = "Google Geocoding unavailable; switched to free OpenStreetMap Nominatim.";
    }
  }

  // 2. Free Nominatim (Pakistan bounded)
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      `${clean}, Pakistan`
    )}&countrycodes=pk&format=json&limit=5`;
    const res = await fetch(nomUrl, {
      headers: { "User-Agent": "EVChargePakistan-StudentProject/1.0" },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const rows = (await res.json()) as Array<{
        display_name: string;
        lat: string;
        lon: string;
      }>;
      if (rows.length > 0) {
        const out = {
          results: rows.map((r) => ({
            displayName: r.display_name,
            lat: Number(r.lat),
            lng: Number(r.lon),
            source: "nominatim" as const,
          })),
          warning,
        };
        await cacheSet(cacheKey, out, 3600);
        return out;
      }
    }
  } catch {
    // Fall through to Photon
  }

  // 3. Free Photon Fallback
  try {
    const phUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
      `${clean} Pakistan`
    )}&limit=5`;
    const res = await fetch(phUrl, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = (await res.json()) as {
        features?: Array<{
          geometry: { coordinates: [number, number] };
          properties: { name?: string; city?: string; country?: string };
        }>;
      };
      const results = (json.features ?? [])
        .filter((f) => (f.properties.country ?? "").toLowerCase().includes("pakistan"))
        .map((f) => ({
          displayName: [f.properties.name, f.properties.city, "Pakistan"]
            .filter(Boolean)
            .join(", "),
          lat: f.geometry.coordinates[1],
          lng: f.geometry.coordinates[0],
          source: "photon" as const,
        }));
      const out = { results, warning };
      await cacheSet(cacheKey, out, 1800);
      return out;
    }
  } catch {
    // Offline fallback
  }

  return {
    results: [],
    warning: "Geocoding services could not be reached. Select a Pakistani city from the dropdown.",
  };
}

export async function computeRouteMatrix(
  origin: LatLng,
  destinations: LatLng[]
): Promise<{ entries: RouteMatrixEntry[]; warning?: string }> {
  if (destinations.length === 0) return { entries: [] };

  const fallbackEstimate = (warn?: string) => ({
    entries: destinations.map((d) => {
      const straight = haversineKm(origin.lat, origin.lng, d.lat, d.lng);
      const roadKm = Number((straight * 1.26).toFixed(2));
      const avgSpeedKmh = roadKm > 40 ? 72 : 38;
      return {
        distanceKm: roadKm,
        durationMin: Math.max(2, Math.round((roadKm / avgSpeedKmh) * 60)),
        source: "haversine_estimate" as const,
      };
    }),
    warning: warn,
  });

  // 1. Optional Google Routes API Matrix (Demo Key)
  const gKey = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim();
  if (gKey && destinations.length <= 20) {
    try {
      const res = await fetch(
        "https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": gKey,
            "X-Goog-FieldMask": "originIndex,destinationIndex,distanceMeters,duration,condition",
          },
          body: JSON.stringify({
            origins: [
              { waypoint: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } } },
            ],
            destinations: destinations.map((d) => ({
              waypoint: { location: { latLng: { latitude: d.lat, longitude: d.lng } } },
            })),
            travelMode: "DRIVE",
          }),
          signal: AbortSignal.timeout(8000),
        }
      );

      if (res.ok) {
        const rows = (await res.json()) as Array<{
          destinationIndex?: number;
          distanceMeters?: number;
          duration?: string;
          condition?: string;
        }>;
        if (Array.isArray(rows) && rows.length === destinations.length) {
          const ordered = new Array<RouteMatrixEntry>(destinations.length);
          for (const row of rows) {
            const idx = row.destinationIndex ?? 0;
            const meters = row.distanceMeters ?? 0;
            const sec = row.duration ? Number(row.duration.replace("s", "")) : 0;
            ordered[idx] = {
              distanceKm: Number((meters / 1000).toFixed(2)),
              durationMin: Math.max(1, Math.round(sec / 60)),
              source: "google_routes",
            };
          }
          if (ordered.every(Boolean)) {
            return { entries: ordered };
          }
        }
      }
    } catch {
      // Fall through cleanly to OSRM
    }
  }

  // 2. Free OSRM Table API (no key required)
  try {
    const coords = [origin, ...destinations]
      .map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`)
      .join(";");
    const destIndices = destinations.map((_, i) => i + 1).join(";");
    const url = `https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&destinations=${destIndices}&annotations=distance,duration`;
    const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
    if (res.ok) {
      const json = (await res.json()) as {
        code?: string;
        distances?: Array<Array<number | null>>;
        durations?: Array<Array<number | null>>;
      };
      if (json.code === "Ok" && json.distances?.[0] && json.durations?.[0]) {
        const entries: RouteMatrixEntry[] = destinations.map((d, idx) => {
          const meters = json.distances![0][idx];
          const sec = json.durations![0][idx];
          if (typeof meters === "number" && typeof sec === "number") {
            return {
              distanceKm: Number((meters / 1000).toFixed(2)),
              durationMin: Math.max(1, Math.round(sec / 60)),
              source: "osrm",
            };
          }
          const straight = haversineKm(origin.lat, origin.lng, d.lat, d.lng);
          const roadKm = Number((straight * 1.26).toFixed(2));
          return {
            distanceKm: roadKm,
            durationMin: Math.max(2, Math.round((roadKm / 45) * 60)),
            source: "haversine_estimate",
          };
        });
        return { entries };
      }
    }
  } catch {
    // Fall through to Haversine estimate
  }

  return fallbackEstimate(
    "Live road routing server (OSRM / Google Routes) could not be reached; using estimated road distances."
  );
}

export async function computeDrivingRoute(
  origin: LatLng,
  destination: LatLng
): Promise<RoutePlanResult> {
  // 1. Free OSRM Route API (and optional Google Routes if configured)
  const gKey = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim();
  if (gKey) {
    try {
      const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": gKey,
          "X-Goog-FieldMask":
            "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps",
        },
        body: JSON.stringify({
          origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
          destination: {
            location: { latLng: { latitude: destination.lat, longitude: destination.lng } },
          },
          travelMode: "DRIVE",
        }),
        signal: AbortSignal.timeout(9000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          routes?: Array<{
            distanceMeters?: number;
            duration?: string;
            polyline?: { encodedPolyline?: string };
            legs?: Array<{
              steps?: Array<{
                distanceMeters?: number;
                staticDuration?: string;
                navigationInstruction?: { instructions?: string };
              }>;
            }>;
          }>;
        };
        const route = data.routes?.[0];
        if (route?.polyline?.encodedPolyline) {
          return {
            distanceKm: Number(((route.distanceMeters ?? 0) / 1000).toFixed(1)),
            durationMin: Math.max(
              1,
              Math.round(Number((route.duration ?? "0s").replace("s", "")) / 60)
            ),
            polyline: decodePolyline(route.polyline.encodedPolyline),
            steps: (route.legs?.[0]?.steps ?? []).map((s) => ({
              instruction: s.navigationInstruction?.instructions ?? "Continue along route",
              distanceMeters: s.distanceMeters ?? 0,
              durationSeconds: Number((s.staticDuration ?? "0s").replace("s", "")),
            })),
            source: "google_routes",
          };
        }
      }
    } catch {
      // Fall back to OSRM
    }
  }

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&steps=true`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (res.ok) {
      const data = (await res.json()) as {
        code?: string;
        routes?: Array<{
          distance: number;
          duration: number;
          geometry: { coordinates: Array<[number, number]> };
          legs?: Array<{
            steps?: Array<{
              distance: number;
              duration: number;
              name?: string;
              maneuver?: { type?: string; modifier?: string };
            }>;
          }>;
        }>;
      };
      const route = data.routes?.[0];
      if (data.code === "Ok" && route) {
        const polyline: Array<[number, number]> = route.geometry.coordinates.map(
          ([lng, lat]) => [lat, lng]
        );
        const steps: RouteStep[] = (route.legs?.[0]?.steps ?? []).map((st) => {
          const action = [st.maneuver?.type, st.maneuver?.modifier]
            .filter(Boolean)
            .join(" ");
          const road = st.name ? ` onto ${st.name}` : "";
          return {
            instruction: `${action || "Continue"}${road}`.trim(),
            distanceMeters: Math.round(st.distance),
            durationSeconds: Math.round(st.duration),
          };
        });
        return {
          distanceKm: Number((route.distance / 1000).toFixed(1)),
          durationMin: Math.max(1, Math.round(route.duration / 60)),
          polyline,
          steps,
          source: "osrm",
        };
      }
    }
  } catch {
    // Fall back to straight line
  }

  const straight = haversineKm(origin.lat, origin.lng, destination.lat, destination.lng);
  const roadKm = Number((straight * 1.26).toFixed(1));
  return {
    distanceKm: roadKm,
    durationMin: Math.max(5, Math.round((roadKm / 70) * 60)),
    polyline: [
      [origin.lat, origin.lng],
      [destination.lat, destination.lng],
    ],
    steps: [
      {
        instruction: "Estimated direct corridor path (live routing unavailable)",
        distanceMeters: Math.round(roadKm * 1000),
        durationSeconds: Math.round((roadKm / 70) * 3600),
      },
    ],
    source: "haversine_estimate",
    warning:
      "Routing API failed or offline; showing estimated direct corridor path instead of road turn-by-turn geometry.",
  };
}

function decodePolyline(encoded: string): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push([lat / 1e5, lng / 1e5]);
  }
  return points;
}
