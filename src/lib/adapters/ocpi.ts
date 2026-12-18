import {
  AdapterFetchResult,
  ChargingDataAdapter,
  NormalizedConnectorInput,
} from "@/lib/adapters/types";
import { ConnectorStatus, ConnectorType, CurrentType } from "@/types/ev";

interface OcpiPartnerConfig {
  operatorName: string;
  operatorSlug: string;
  locationsUrl: string;
  token: string;
}

interface OcpiLocation {
  id: string;
  name?: string;
  address?: string;
  city?: string;
  coordinates?: { latitude: string; longitude: string };
  opening_times?: { twentyfourseven?: boolean };
  evses?: Array<{
    uid: string;
    status?: string;
    last_updated?: string;
    connectors?: Array<{
      standard?: string;
      power_type?: string;
      max_electric_power?: number;
    }>;
  }>;
}

function mapOcpiStatus(status?: string): ConnectorStatus {
  switch ((status ?? "").toUpperCase()) {
    case "AVAILABLE":
      return "AVAILABLE";
    case "CHARGING":
      return "CHARGING";
    case "RESERVED":
    case "BLOCKED":
      return "OCCUPIED";
    case "INOPERATIVE":
    case "OUTOFORDER":
    case "REMOVED":
      return "OUT_OF_SERVICE";
    default:
      return "UNKNOWN";
  }
}

function mapOcpiConnector(standard = "", powerType = ""): {
  connectorType: ConnectorType;
  currentType: CurrentType;
} {
  const s = standard.toUpperCase();
  const isDc = powerType.toUpperCase() === "DC";
  if (s.includes("IEC_62196_T2_COMBO")) return { connectorType: "CCS2", currentType: "DC" };
  if (s.includes("CHADEMO")) return { connectorType: "CHADEMO", currentType: "DC" };
  if (s.includes("GBT")) return { connectorType: isDc ? "GBT_DC" : "GBT_AC", currentType: isDc ? "DC" : "AC" };
  if (s.includes("IEC_62196_T1_COMBO")) return { connectorType: "CCS1", currentType: "DC" };
  if (s.includes("IEC_62196_T1")) return { connectorType: "TYPE_1", currentType: "AC" };
  return { connectorType: "TYPE_2", currentType: isDc ? "DC" : "AC" };
}

/**
 * Standard OCPI 2.2.1 adapter for Pakistani charging networks that expose authorized
 * OCPI /locations endpoints. Configured via OCPI_PARTNER_ENDPOINTS JSON env var.
 */
export class Ocpi221Adapter implements ChargingDataAdapter {
  readonly name = "ocpi";

  async fetchPakistanStations(): Promise<AdapterFetchResult> {
    const raw = process.env.OCPI_PARTNER_ENDPOINTS?.trim();
    if (!raw || raw === "[]") {
      return {
        adapterName: this.name,
        stations: [],
        warnings: [],
        skippedReason:
          "No authorized OCPI 2.2.1 partner endpoints configured in OCPI_PARTNER_ENDPOINTS.",
      };
    }

    let partners: OcpiPartnerConfig[] = [];
    try {
      partners = JSON.parse(raw) as OcpiPartnerConfig[];
    } catch {
      return {
        adapterName: this.name,
        stations: [],
        warnings: ["Invalid JSON in OCPI_PARTNER_ENDPOINTS"],
      };
    }

    const stations: AdapterFetchResult["stations"] = [];
    const warnings: string[] = [];

    for (const partner of partners) {
      try {
        const res = await fetch(partner.locationsUrl, {
          headers: {
            Authorization: `Token ${partner.token}`,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) {
          warnings.push(`OCPI (${partner.operatorName}) HTTP ${res.status}`);
          continue;
        }
        const json = (await res.json()) as { data?: OcpiLocation[] };
        for (const loc of json.data ?? []) {
          const lat = Number(loc.coordinates?.latitude);
          const lng = Number(loc.coordinates?.longitude);
          if (Number.isNaN(lat) || Number.isNaN(lng)) continue;

          const connectors: NormalizedConnectorInput[] = [];
          for (const evse of loc.evses ?? []) {
            const c = evse.connectors?.[0];
            const mapped = mapOcpiConnector(c?.standard, c?.power_type);
            const kw =
              c?.max_electric_power && c.max_electric_power > 1000
                ? Math.round(c.max_electric_power / 1000)
                : c?.max_electric_power || (mapped.currentType === "DC" ? 60 : 22);
            connectors.push({
              evseUid: evse.uid,
              connectorType: mapped.connectorType,
              currentType: mapped.currentType,
              maxPowerKw: kw,
              quantity: 1,
              status: mapOcpiStatus(evse.status),
              statusSource: "live_ocpi",
              lastStatusAt: evse.last_updated ?? new Date().toISOString(),
            });
          }

          stations.push({
            externalSourceId: `ocpi-${partner.operatorSlug}-${loc.id}`,
            dataSource: "ocpi",
            operatorSlug: partner.operatorSlug,
            operatorName: partner.operatorName,
            name: loc.name ?? `${partner.operatorName} Station`,
            address: loc.address ?? "Pakistan",
            city: loc.city ?? "Pakistan",
            province: "Pakistan",
            latitude: lat,
            longitude: lng,
            openingHoursSummary: loc.opening_times?.twentyfourseven
              ? "24/7 (OCPI Reported)"
              : "See operator schedule",
            is247: Boolean(loc.opening_times?.twentyfourseven),
            amenities: [],
            verificationStatus: "verified",
            liveStatusSupported: true,
            connectors,
          });
        }
      } catch (err) {
        warnings.push(
          `OCPI (${partner.operatorName}): ${err instanceof Error ? err.message : "Failed"}`
        );
      }
    }

    return { adapterName: this.name, stations, warnings };
  }
}
