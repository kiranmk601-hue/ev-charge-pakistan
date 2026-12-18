import { ChargingDataAdapter, AdapterFetchResult, NormalizedConnectorInput } from "@/lib/adapters/types";
import { ConnectorType, CurrentType } from "@/types/ev";

interface OcmPoi {
  ID: number;
  AddressInfo?: {
    Title?: string;
    AddressLine1?: string;
    Town?: string;
    StateOrProvince?: string;
    Latitude?: number;
    Longitude?: number;
    ContactTelephone1?: string;
  };
  OperatorInfo?: {
    Title?: string;
  };
  Connections?: Array<{
    ID?: number;
    ConnectionType?: { FormalName?: string; Title?: string };
    CurrentType?: { Title?: string };
    PowerKW?: number;
    Quantity?: number;
  }>;
  StatusType?: { IsOperational?: boolean };
}

function mapOcmConnector(title = "", currentTitle = ""): {
  connectorType: ConnectorType;
  currentType: CurrentType;
} {
  const lower = title.toLowerCase();
  const isDc = currentTitle.toLowerCase().includes("dc");
  if (lower.includes("ccs") || lower.includes("combo 2")) {
    return { connectorType: "CCS2", currentType: "DC" };
  }
  if (lower.includes("chademo")) {
    return { connectorType: "CHADEMO", currentType: "DC" };
  }
  if (lower.includes("gb/t") || lower.includes("gbt")) {
    return { connectorType: isDc ? "GBT_DC" : "GBT_AC", currentType: isDc ? "DC" : "AC" };
  }
  if (lower.includes("type 1") || lower.includes("j1772")) {
    return { connectorType: "TYPE_1", currentType: "AC" };
  }
  return { connectorType: "TYPE_2", currentType: isDc ? "DC" : "AC" };
}

export class OpenChargeMapAdapter implements ChargingDataAdapter {
  readonly name = "open_charge_map";

  async fetchPakistanStations(): Promise<AdapterFetchResult> {
    const apiKey = process.env.OPEN_CHARGE_MAP_API_KEY?.trim();
    if (!apiKey) {
      return {
        adapterName: this.name,
        stations: [],
        warnings: [],
        skippedReason:
          "OPEN_CHARGE_MAP_API_KEY is not configured (OCM requires a free account API key; no credit card required).",
      };
    }

    try {
      const url =
        "https://api.openchargemap.io/v3/poi/?output=json&countrycode=PK&maxresults=250&compact=false&verbose=false";
      const res = await fetch(url, {
        headers: {
          "X-API-Key": apiKey,
          "User-Agent": "EVChargePakistan-StudentProject/1.0",
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        return {
          adapterName: this.name,
          stations: [],
          warnings: [`Open Charge Map API returned HTTP ${res.status}`],
        };
      }

      const data = (await res.json()) as OcmPoi[];
      const stations = data
        .filter(
          (p) =>
            typeof p.AddressInfo?.Latitude === "number" &&
            typeof p.AddressInfo?.Longitude === "number"
        )
        .map((p) => {
          const info = p.AddressInfo!;
          const connectors: NormalizedConnectorInput[] = (p.Connections ?? []).map(
            (c, idx) => {
              const mapped = mapOcmConnector(
                c.ConnectionType?.Title ?? c.ConnectionType?.FormalName,
                c.CurrentType?.Title
              );
              return {
                evseUid: `ocm-${p.ID}-${c.ID ?? idx}`,
                connectorType: mapped.connectorType,
                currentType: mapped.currentType,
                maxPowerKw: c.PowerKW && c.PowerKW > 0 ? c.PowerKW : mapped.currentType === "DC" ? 50 : 22,
                quantity: c.Quantity && c.Quantity > 0 ? c.Quantity : 1,
                status: p.StatusType?.IsOperational === false ? "OUT_OF_SERVICE" : "UNKNOWN",
                statusSource: "unavailable",
              };
            }
          );

          return {
            externalSourceId: `ocm-${p.ID}`,
            dataSource: "open_charge_map" as const,
            sourceUrl: `https://openchargemap.org/site/poi/details/${p.ID}`,
            operatorName: p.OperatorInfo?.Title ?? "Open Charge Map Entry",
            name: info.Title || "OCM Charging Station",
            address: info.AddressLine1 || info.Town || "Pakistan",
            city: info.Town || "Pakistan",
            province: info.StateOrProvince || "Pakistan",
            latitude: info.Latitude!,
            longitude: info.Longitude!,
            openingHoursSummary: "Hours not verified via Open Charge Map",
            is247: false,
            contactPhone: info.ContactTelephone1 ?? null,
            amenities: [],
            verificationStatus: "community_reported" as const,
            liveStatusSupported: false,
            connectors:
              connectors.length > 0
                ? connectors
                : [
                    {
                      evseUid: `ocm-${p.ID}-default`,
                      connectorType: "TYPE_2" as const,
                      currentType: "AC" as const,
                      maxPowerKw: 22,
                      quantity: 1,
                      status: "UNKNOWN" as const,
                      statusSource: "unavailable" as const,
                    },
                  ],
          };
        });

      return {
        adapterName: this.name,
        stations,
        warnings: [],
      };
    } catch (err) {
      return {
        adapterName: this.name,
        stations: [],
        warnings: [err instanceof Error ? err.message : "OCM fetch failed"],
      };
    }
  }
}
