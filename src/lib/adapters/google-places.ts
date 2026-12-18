import { ChargingDataAdapter, AdapterFetchResult } from "@/lib/adapters/types";

interface GooglePlaceResult {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  nationalPhoneNumber?: string;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
}

/**
 * Uses Google Places API (New) only when GOOGLE_MAPS_SERVER_API_KEY (e.g. Google Maps Demo Key)
 * is configured. Explicitly marks liveStatusSupported = false because Google Places is treated as
 * directory discovery rather than guaranteed live Pakistani EV telemetry.
 */
export class GooglePlacesEvAdapter implements ChargingDataAdapter {
  readonly name = "google_places";

  async fetchPakistanStations(): Promise<AdapterFetchResult> {
    const apiKey = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim();
    if (!apiKey) {
      return {
        adapterName: this.name,
        stations: [],
        warnings: [],
        skippedReason:
          "GOOGLE_MAPS_SERVER_API_KEY is unset; relying on free OSM Overpass & Verified Public Registry.",
      };
    }

    const queries = [
      { text: "EV charging station Lahore Pakistan", city: "Lahore", province: "Punjab" },
      { text: "EV charging station Karachi Pakistan", city: "Karachi", province: "Sindh" },
      { text: "EV charging station Islamabad Pakistan", city: "Islamabad", province: "ICT" },
    ];

    const stations: AdapterFetchResult["stations"] = [];
    const warnings: string[] = [];

    for (const q of queries) {
      try {
        const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask":
              "places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.regularOpeningHours",
          },
          body: JSON.stringify({
            textQuery: q.text,
            includedType: "electric_vehicle_charging_station",
            maxResultCount: 10,
          }),
          signal: AbortSignal.timeout(10000),
        });

        if (!res.ok) {
          const text = await res.text();
          warnings.push(`Google Places (${q.city}) HTTP ${res.status}: ${text.slice(0, 140)}`);
          continue;
        }

        const json = (await res.json()) as { places?: GooglePlaceResult[] };
        for (const p of json.places ?? []) {
          if (!p.location) continue;
          stations.push({
            externalSourceId: `gplaces-${p.id}`,
            dataSource: "google_places",
            sourceUrl: `https://www.google.com/maps/place/?q=place_id:${p.id}`,
            operatorName: "Google Places Directory",
            name: p.displayName?.text ?? `EV Charger (${q.city})`,
            address: p.formattedAddress ?? `${q.city}, Pakistan`,
            city: q.city,
            province: q.province,
            latitude: p.location.latitude,
            longitude: p.location.longitude,
            openingHoursSummary:
              p.regularOpeningHours?.weekdayDescriptions?.[0] ??
              "Check Google Places listing",
            is247: Boolean(
              p.regularOpeningHours?.weekdayDescriptions?.some((d) =>
                d.toLowerCase().includes("24 hours")
              )
            ),
            contactPhone: p.nationalPhoneNumber ?? null,
            amenities: [],
            verificationStatus: "unverified",
            liveStatusSupported: false,
            connectors: [
              {
                evseUid: `gplaces-${p.id}-default`,
                connectorType: "CCS2",
                currentType: "DC",
                maxPowerKw: 50,
                quantity: 1,
                status: "UNKNOWN",
                statusSource: "unavailable",
              },
            ],
          });
        }
      } catch (err) {
        warnings.push(
          `Google Places (${q.city}): ${err instanceof Error ? err.message : "Network error"}`
        );
      }
    }

    return {
      adapterName: this.name,
      stations,
      warnings,
    };
  }
}
