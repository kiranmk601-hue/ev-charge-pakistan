export type ConnectorType =
  | "CCS2"
  | "TYPE_2"
  | "CHADEMO"
  | "GBT_DC"
  | "GBT_AC"
  | "CCS1"
  | "TYPE_1";

export type CurrentType = "AC" | "DC";

export type ConnectorStatus =
  | "AVAILABLE"
  | "OCCUPIED"
  | "CHARGING"
  | "OUT_OF_SERVICE"
  | "UNKNOWN";

export type StatusSource =
  | "live_ocpi"
  | "live_ocpp"
  | "operator_manual"
  | "community"
  | "unavailable";

export type StationDataSource =
  | "ocpi"
  | "ocpp"
  | "open_charge_map"
  | "osm_overpass"
  | "google_places"
  | "operator_portal"
  | "verified_public_registry";

export type VerificationStatus =
  | "verified"
  | "community_reported"
  | "unverified";

export type AllocationMode = "nearest" | "fastest" | "best_overall";

export type UserRole = "driver" | "operator" | "admin";

export interface OperatorInfo {
  id: string;
  name: string;
  slug: string;
  website?: string | null;
  supportPhone?: string | null;
  supportEmail?: string | null;
  integrationType: "ocpi" | "ocpp" | "open_data" | "manual";
  isVerified: boolean;
}

export interface ConnectorInfo {
  id: string;
  stationId: string;
  evseUid?: string | null;
  connectorType: ConnectorType;
  currentType: CurrentType;
  maxPowerKw: number;
  quantity: number;
  status: ConnectorStatus;
  statusSource: StatusSource;
  lastStatusAt?: string | null;
}

export interface PricingTariffInfo {
  id: string;
  stationId: string;
  connectorId?: string | null;
  currency: string;
  pricePerKwh: number | null;
  sessionFeePkr?: number | null;
  idleFeePerMinPkr?: number | null;
  pricingNotes?: string | null;
  source: string;
  isVerified: boolean;
  verifiedAt?: string | null;
}

export interface ChargingStation {
  id: string;
  operatorId?: string | null;
  operator?: OperatorInfo | null;
  name: string;
  address: string;
  city: string;
  province: string;
  latitude: number;
  longitude: number;
  openingHours: {
    summary: string;
    schedule?: Record<string, string>;
  };
  is247: boolean;
  contactPhone?: string | null;
  amenities: string[];
  dataSource: StationDataSource;
  sourceUrl?: string | null;
  externalSourceId?: string | null;
  verificationStatus: VerificationStatus;
  liveStatusSupported: boolean;
  reliabilityScore: number;
  lastVerifiedAt?: string | null;
  lastSyncedAt: string;
  isActive: boolean;
  connectors: ConnectorInfo[];
  pricing?: PricingTariffInfo[];
  distanceKm?: number | null;
  openReportsCount?: number;
}

export interface VehicleProfile {
  id: string;
  userId?: string | null;
  isCatalog: boolean;
  make: string;
  model: string;
  variant?: string | null;
  year?: number | null;
  batteryCapacityKwh: number;
  rangeKm?: number;
  supportedConnectors: ConnectorType[];
  maxAcKw: number;
  maxDcKw: number;
  currentSocPct: number;
  targetSocPct: number;
  isDefault?: boolean;
  notes?: string | null;
}

export interface StationFilterState {
  city: string;
  query: string;
  radiusKm: number | "all";
  connectors: ConnectorType[];
  currentType: "ALL" | CurrentType;
  minPowerKw: number;
  maxPowerKw: number;
  maxPricePkr: number | null;
  availableOnly: boolean;
  open247Only: boolean;
  verifiedOnly: boolean;
}

export interface ScoreBreakdown {
  distanceScore: number;
  travelTimeScore: number;
  availabilityScore: number;
  powerScore: number;
  compatibilityScore: number;
  priceScore: number;
  hoursScore: number;
  reliabilityFreshnessScore: number;
  totalScore: number;
}

export interface RecommendedStation {
  station: ChargingStation;
  rank: number;
  mode: AllocationMode;
  compatibleConnectors: ConnectorInfo[];
  isCompatible: boolean;
  drivingDistanceKm: number;
  drivingDurationMin: number;
  routeSource: "google_routes" | "osrm" | "haversine_estimate";
  estimatedChargeMinutes: number | null;
  estimatedEnergyKwh: number | null;
  chargeTimeBasis: string;
  bestChargerKw: number;
  scoreBreakdown: ScoreBreakdown;
  recommendationReasons: string[];
  warnings: string[];
}

export interface UserReportItem {
  id: string;
  stationId: string;
  stationName?: string;
  stationCity?: string;
  reportType:
    | "wrong_location"
    | "wrong_status"
    | "wrong_price"
    | "out_of_service"
    | "duplicate"
    | "missing_info";
  description: string;
  reportedStatus?: string | null;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  createdAt: string;
  resolvedAt?: string | null;
}
