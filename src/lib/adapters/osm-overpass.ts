import { ChargingDataAdapter, AdapterFetchResult, NormalizedConnectorInput } from "@/lib/adapters/types";

interface OverpassElement {
  id: number;
  type: "node" | "way" | "relation";
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const OVERPASS_ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

function parseOsmConnectors(tags: Record<string, string>): NormalizedConnectorInput[] {
  const connectors: NormalizedConnectorInput[] = [];
  const parseKw = (raw?: string, fallback = 22) => {
    if (!raw) return fallback;
    const match = raw.match(/[\d.]+/);
    return match ? Math.max(1, Number(match[0])) : fallback;
  };

  if (tags["socket:type2_combo"] || tags["socket:ccs"] || tags["socket:ccs2"]) {
    connectors.push({
      evseUid: "osm-ccs2",
      connectorType: "CCS2",
      currentType: "DC",
      maxPowerKw: parseKw(
        tags["socket:type2_combo:output"] ?? tags["socket:ccs:output"],
        50
      ),
      quantity: Number(tags["socket:type2_combo"] ?? tags["socket:ccs"] ?? 1) || 1,
      status: "UNKNOWN",
      statusSource: "unavailable",
    });
  }
  if (tags["socket:chademo"]) {
    connectors.push({
      evseUid: "osm-chademo",
      connectorType: "CHADEMO",
      currentType: "DC",
      maxPowerKw: parseKw(tags["socket:chademo:output"], 50),
      quantity: Number(tags["socket:chademo"]) || 1,
      status: "UNKNOWN",
      statusSource: "unavailable",
    });
  }
  if (tags["socket:type2"]) {
    connectors.push({
      evseUid: "osm-type2",
      connectorType: "TYPE_2",
      currentType: "AC",
      maxPowerKw: parseKw(tags["socket:type2:output"], 22),
      quantity: Number(tags["socket:type2"]) || 1,
      status: "UNKNOWN",
      statusSource: "unavailable",
    });
  }

  if (connectors.length === 0) {
    connectors.push({
      evseUid: "osm-default-type2",
      connectorType: "TYPE_2",
      currentType: "AC",
      maxPowerKw: parseKw(tags["maxpower"] ?? tags["output"], 22),
      quantity: Number(tags["capacity"]) || 1,
      status: "UNKNOWN",
      statusSource: "unavailable",
    });
  }
  return connectors;
}

function inferCityFromCoords(lat: number, lng: number, tagCity?: string): { city: string; province: string } {
  if (tagCity && tagCity.trim()) {
    return { city: tagCity.trim(), province: "Pakistan" };
  }
  if (lat > 24.7 && lat < 25.1 && lng > 66.8 && lng < 67.3) return { city: "Karachi", province: "Sindh" };
  if (lat > 31.3 && lat < 31.7 && lng > 74.1 && lng < 74.6) return { city: "Lahore", province: "Punjab" };
  if (lat > 33.45 && lat < 33.85 && lng > 72.8 && lng < 73.3) return { city: "Islamabad / Rawalpindi", province: "ICT / Punjab" };
  if (lat > 33.8 && lat < 34.2 && lng > 71.3 && lng < 71.8) return { city: "Peshawar", province: "KPK" };
  return { city: "Pakistan", province: "Pakistan" };
}

export class OsmOverpassAdapter implements ChargingDataAdapter {
  readonly name = "osm_overpass";

  async fetchPakistanStations(): Promise<AdapterFetchResult> {
    const query = `[out:json][timeout:20];(node["amenity"="charging_station"](23.5,60.8,37.1,77.8);way["amenity"="charging_station"](23.5,60.8,37.1,77.8););out center tags;`;
    const body = `data=${encodeURIComponent(query)}`;
    const warnings: string[] = [];

    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "EVChargePakistan-StudentProject/1.0",
            Accept: "application/json",
          },
          body,
          signal: AbortSignal.timeout(20000),
        });
        if (!res.ok) {
          warnings.push(`${endpoint} returned HTTP ${res.status}`);
          continue;
        }
        const json = (await res.json()) as { elements?: OverpassElement[] };
        const elements = json.elements ?? [];
        const stations = elements
          .map((el) => {
            const lat = el.lat ?? el.center?.lat;
            const lon = el.lon ?? el.center?.lon;
            if (typeof lat !== "number" || typeof lon !== "number") return null;
            const tags = el.tags ?? {};
            const inferred = inferCityFromCoords(lat, lon, tags["addr:city"]);
            const name =
              tags.name ||
              tags.operator ||
              `OSM EV Charging Station (${inferred.city})`;
            const address =
              [tags["addr:street"], tags["addr:suburb"], inferred.city]
                .filter(Boolean)
                .join(", ") || `${inferred.city}, Pakistan`;
            return {
              externalSourceId: `osm-${el.type}-${el.id}`,
              dataSource: "osm_overpass" as const,
              sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
              operatorSlug: "osm-community",
              operatorName: tags.operator ?? "OpenStreetMap Contributors",
              name,
              address,
              city: inferred.city,
              province: inferred.province,
              latitude: lat,
              longitude: lon,
              openingHoursSummary: tags.opening_hours ?? "Hours not listed on OpenStreetMap",
              is247: tags.opening_hours === "24/7",
              contactPhone: tags.phone ?? tags["contact:phone"] ?? null,
              amenities: tags.fee === "no" ? ["Free Parking Reported"] : [],
              verificationStatus: "community_reported" as const,
              liveStatusSupported: false,
              connectors: parseOsmConnectors(tags),
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        return {
          adapterName: this.name,
          stations,
          warnings,
        };
      } catch (err) {
        warnings.push(`${endpoint}: ${err instanceof Error ? err.message : "Network error"}`);
      }
    }

    return {
      adapterName: this.name,
      stations: [],
      warnings,
      skippedReason: "All Overpass mirrors timed out or were unavailable.",
    };
  }
}
