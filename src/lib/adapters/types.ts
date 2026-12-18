import {
  ConnectorStatus,
  ConnectorType,
  CurrentType,
  StationDataSource,
  StatusSource,
  VerificationStatus,
} from "@/types/ev";

export interface NormalizedConnectorInput {
  evseUid: string;
  connectorType: ConnectorType;
  currentType: CurrentType;
  maxPowerKw: number;
  quantity: number;
  status: ConnectorStatus;
  statusSource: StatusSource;
  lastStatusAt?: string | null;
}

export interface NormalizedStationInput {
  externalSourceId: string;
  dataSource: StationDataSource;
  sourceUrl?: string | null;
  operatorSlug?: string | null;
  operatorName?: string | null;
  name: string;
  address: string;
  city: string;
  province: string;
  latitude: number;
  longitude: number;
  openingHoursSummary: string;
  is247: boolean;
  contactPhone?: string | null;
  amenities: string[];
  verificationStatus: VerificationStatus;
  liveStatusSupported: boolean;
  connectors: NormalizedConnectorInput[];
  verifiedPricePerKwhPkr?: number | null;
}

export interface AdapterFetchResult {
  adapterName: string;
  stations: NormalizedStationInput[];
  warnings: string[];
  skippedReason?: string;
}

export interface ChargingDataAdapter {
  readonly name: string;
  fetchPakistanStations(): Promise<AdapterFetchResult>;
}
