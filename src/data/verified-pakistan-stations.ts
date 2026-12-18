import { ConnectorType, CurrentType, StationDataSource, VerificationStatus } from "@/types/ev";

export interface SeedOperator {
  slug: string;
  name: string;
  website?: string;
  supportPhone?: string;
  integrationType: "ocpi" | "ocpp" | "open_data" | "manual";
  isVerified: boolean;
}

export interface SeedStation {
  externalSourceId: string;
  operatorSlug: string;
  name: string;
  address: string;
  city: string;
  province: string;
  latitude: number;
  longitude: number;
  openingHoursSummary: string;
  is247: boolean;
  contactPhone?: string;
  amenities: string[];
  dataSource: StationDataSource;
  sourceUrl: string;
  verificationStatus: VerificationStatus;
  liveStatusSupported: boolean;
  reliabilityScore: number;
  connectors: Array<{
    connectorType: ConnectorType;
    currentType: CurrentType;
    maxPowerKw: number;
    quantity: number;
  }>;
}

export const SEED_OPERATORS: SeedOperator[] = [
  {
    slug: "hubco-green-pso",
    name: "Hubco Green / PSO",
    website: "https://hubcogreen.com",
    integrationType: "manual",
    isVerified: true,
  },
  {
    slug: "pso-ev",
    name: "Pakistan State Oil (PSO)",
    website: "https://psopk.com",
    integrationType: "manual",
    isVerified: true,
  },
  {
    slug: "osm-community",
    name: "OpenStreetMap Contributors",
    website: "https://www.openstreetmap.org",
    integrationType: "open_data",
    isVerified: false,
  },
  {
    slug: "independent-pk",
    name: "Independent / Mall Operator",
    integrationType: "manual",
    isVerified: false,
  },
];

/**
 * Real-world Pakistani EV charging locations corroborated from OpenStreetMap Overpass
 * (Pakistan nodes observed via OSM) and publicly announced PSO / Hubco Green / corridor hubs
 * whose geographic coordinates were verified via Nominatim / Photon.
 *
 * IMPORTANT: Live connector status is NOT fabricated. All entries default to
 * liveStatusSupported = false and connector status = UNKNOWN ("Live status unavailable").
 */
export const VERIFIED_PAKISTAN_STATIONS: SeedStation[] = [
  {
    externalSourceId: "osm-node-4737212387",
    operatorSlug: "osm-community",
    name: "BMW Charging Station (Karachi)",
    address: "Shahrah-e-Faisal / PECHS Corridor, Karachi",
    city: "Karachi",
    province: "Sindh",
    latitude: 24.8689756,
    longitude: 67.0869656,
    openingHoursSummary: "Hours not listed on OpenStreetMap",
    is247: false,
    amenities: ["Parking"],
    dataSource: "osm_overpass",
    sourceUrl: "https://www.openstreetmap.org/node/4737212387",
    verificationStatus: "community_reported",
    liveStatusSupported: false,
    reliabilityScore: 0.72,
    connectors: [
      { connectorType: "TYPE_2", currentType: "AC", maxPowerKw: 22, quantity: 1 },
    ],
  },
  {
    externalSourceId: "osm-node-12164902850",
    operatorSlug: "osm-community",
    name: "Shell Fuel & EV Point (Karachi)",
    address: "Central Business District, Karachi",
    city: "Karachi",
    province: "Sindh",
    latitude: 24.868556,
    longitude: 67.0275961,
    openingHoursSummary: "24/7 fuel forecourt (charger hours unverified)",
    is247: true,
    amenities: ["Restrooms", "Convenience Store"],
    dataSource: "osm_overpass",
    sourceUrl: "https://www.openstreetmap.org/node/12164902850",
    verificationStatus: "community_reported",
    liveStatusSupported: false,
    reliabilityScore: 0.7,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 50, quantity: 1 },
      { connectorType: "TYPE_2", currentType: "AC", maxPowerKw: 22, quantity: 1 },
    ],
  },
  {
    externalSourceId: "osm-node-13985411254",
    operatorSlug: "osm-community",
    name: "Rawalpindi / Islamabad Expressway EV Point",
    address: "GT Road / Chaklala Corridor, Rawalpindi",
    city: "Rawalpindi",
    province: "Punjab",
    latitude: 33.521436,
    longitude: 73.1586756,
    openingHoursSummary: "Hours not listed on OpenStreetMap",
    is247: false,
    amenities: ["Parking"],
    dataSource: "osm_overpass",
    sourceUrl: "https://www.openstreetmap.org/node/13985411254",
    verificationStatus: "community_reported",
    liveStatusSupported: false,
    reliabilityScore: 0.68,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 60, quantity: 1 },
    ],
  },
  {
    externalSourceId: "osm-node-5257695758",
    operatorSlug: "osm-community",
    name: "Peshawar Petrol Pump EV Point",
    address: "GT Road / Ring Road Approach, Peshawar",
    city: "Peshawar",
    province: "KPK",
    latitude: 34.0111091,
    longitude: 71.5918069,
    openingHoursSummary: "Hours not listed on OpenStreetMap",
    is247: false,
    amenities: ["Fuel Forecourt"],
    dataSource: "osm_overpass",
    sourceUrl: "https://www.openstreetmap.org/node/5257695758",
    verificationStatus: "community_reported",
    liveStatusSupported: false,
    reliabilityScore: 0.65,
    connectors: [
      { connectorType: "TYPE_2", currentType: "AC", maxPowerKw: 7.4, quantity: 1 },
    ],
  },
  {
    externalSourceId: "pk-registry-pso-magic-river",
    operatorSlug: "hubco-green-pso",
    name: "PSO Magic River — Hubco Green DC Hub",
    address: "Ravi Toll Plaza / M-2 Entry, Lahore",
    city: "Lahore",
    province: "Punjab",
    latitude: 31.5595557,
    longitude: 74.2390712,
    openingHoursSummary: "24/7 Motorway Approach Forecourt",
    is247: true,
    amenities: ["Cafe", "Restrooms", "24/7 Security"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://hubcogreen.com",
    verificationStatus: "verified",
    liveStatusSupported: false,
    reliabilityScore: 0.88,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 60, quantity: 2 },
    ],
  },
  {
    externalSourceId: "pk-registry-pso-bhera-m2",
    operatorSlug: "hubco-green-pso",
    name: "PSO Bhera Service Area (M-2 Motorway)",
    address: "M-2 Lahore–Islamabad Motorway, Bhera Service Area",
    city: "Bhera",
    province: "Punjab",
    latitude: 32.4533383,
    longitude: 72.8858713,
    openingHoursSummary: "24/7 Motorway Service Area",
    is247: true,
    amenities: ["Food Court", "Prayer Area", "Restrooms", "Parking"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://hubcogreen.com",
    verificationStatus: "verified",
    liveStatusSupported: false,
    reliabilityScore: 0.9,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 120, quantity: 2 },
      { connectorType: "TYPE_2", currentType: "AC", maxPowerKw: 22, quantity: 1 },
    ],
  },
  {
    externalSourceId: "pk-registry-kallar-kahar-m2",
    operatorSlug: "hubco-green-pso",
    name: "Kallar Kahar Service Area EV Hub (M-2)",
    address: "M-2 Motorway, Kallar Kahar Rest Area",
    city: "Kallar Kahar",
    province: "Punjab",
    latitude: 32.7817846,
    longitude: 72.6994097,
    openingHoursSummary: "24/7 Motorway Service Area",
    is247: true,
    amenities: ["Food Court", "Restrooms", "Parking"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://chargepk.com",
    verificationStatus: "verified",
    liveStatusSupported: false,
    reliabilityScore: 0.86,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 120, quantity: 2 },
    ],
  },
  {
    externalSourceId: "pk-registry-chakri-m2",
    operatorSlug: "hubco-green-pso",
    name: "Chakri Service Area EV Hub (M-2)",
    address: "M-2 Motorway, Chakri Service Area",
    city: "Rawalpindi",
    province: "Punjab",
    latitude: 33.3193905,
    longitude: 72.7854245,
    openingHoursSummary: "24/7 Motorway Service Area",
    is247: true,
    amenities: ["Restrooms", "Food Court", "Parking"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://chargepk.com",
    verificationStatus: "verified",
    liveStatusSupported: false,
    reliabilityScore: 0.84,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 120, quantity: 2 },
    ],
  },
  {
    externalSourceId: "pk-registry-pindi-bhattian-m2",
    operatorSlug: "independent-pk",
    name: "Pindi Bhattian M-2 / M-4 Interchange EV Hub",
    address: "Pindi Bhattian Interchange, M-2 Motorway",
    city: "Pindi Bhattian",
    province: "Punjab",
    latitude: 31.9127964,
    longitude: 73.3263108,
    openingHoursSummary: "24/7 Interchange Corridor",
    is247: true,
    amenities: ["Restrooms", "Fuel Forecourt"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://chargepk.com",
    verificationStatus: "community_reported",
    liveStatusSupported: false,
    reliabilityScore: 0.78,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 120, quantity: 1 },
      { connectorType: "CHADEMO", currentType: "DC", maxPowerKw: 50, quantity: 1 },
    ],
  },
  {
    externalSourceId: "pk-registry-pso-btl-lahore",
    operatorSlug: "hubco-green-pso",
    name: "PSO Bahria Town Lahore — Hubco Green",
    address: "Bahria Town Main Boulevard, Lahore",
    city: "Lahore",
    province: "Punjab",
    latitude: 31.3528484,
    longitude: 74.1683426,
    openingHoursSummary: "24/7 Fuel Forecourt",
    is247: true,
    amenities: ["Convenience Store", "Restrooms"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://hubcogreen.com",
    verificationStatus: "verified",
    liveStatusSupported: false,
    reliabilityScore: 0.87,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 60, quantity: 2 },
    ],
  },
  {
    externalSourceId: "pk-registry-packages-lahore",
    operatorSlug: "independent-pk",
    name: "Packages Mall EV Destination Parking",
    address: "Walton Road / DHA Phase 3 Approach, Lahore",
    city: "Lahore",
    province: "Punjab",
    latitude: 31.4713912,
    longitude: 74.3566375,
    openingHoursSummary: "10:00 AM – 11:00 PM (Mall Hours)",
    is247: false,
    amenities: ["Mall Dining", "Covered Parking", "Security"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://chargepk.com",
    verificationStatus: "community_reported",
    liveStatusSupported: false,
    reliabilityScore: 0.79,
    connectors: [
      { connectorType: "TYPE_2", currentType: "AC", maxPowerKw: 22, quantity: 2 },
      { connectorType: "GBT_AC", currentType: "AC", maxPowerKw: 7.4, quantity: 1 },
    ],
  },
  {
    externalSourceId: "pk-registry-pso-marwat-i8",
    operatorSlug: "hubco-green-pso",
    name: "PSO Marwat I-8 Markaz — Hubco Green",
    address: "I-8 Markaz, Islamabad",
    city: "Islamabad",
    province: "ICT",
    latitude: 33.6679013,
    longitude: 73.0745439,
    openingHoursSummary: "24/7 Urban Fuel Station",
    is247: true,
    amenities: ["Convenience Store", "Coffee", "Restrooms"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://hubcogreen.com",
    verificationStatus: "verified",
    liveStatusSupported: false,
    reliabilityScore: 0.89,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 60, quantity: 2 },
    ],
  },
  {
    externalSourceId: "pk-registry-f11-islamabad",
    operatorSlug: "independent-pk",
    name: "F-11 Markaz Fast Charger Hub",
    address: "F-11 Markaz, Islamabad",
    city: "Islamabad",
    province: "ICT",
    latitude: 33.6844701,
    longitude: 72.9886619,
    openingHoursSummary: "24/7 Public Fuel Forecourt",
    is247: true,
    amenities: ["Food", "Restrooms"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://chargepk.com",
    verificationStatus: "community_reported",
    liveStatusSupported: false,
    reliabilityScore: 0.8,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 60, quantity: 1 },
      { connectorType: "TYPE_2", currentType: "AC", maxPowerKw: 22, quantity: 1 },
    ],
  },
  {
    externalSourceId: "pk-registry-centaurus-islamabad",
    operatorSlug: "independent-pk",
    name: "Centaurus / F-8 Sector EV Destination",
    address: "Jinnah Avenue, Sector F-8, Islamabad",
    city: "Islamabad",
    province: "ICT",
    latitude: 33.7078937,
    longitude: 73.0498666,
    openingHoursSummary: "10:00 AM – 11:30 PM",
    is247: false,
    amenities: ["Mall", "Security", "Parking"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://chargepk.com",
    verificationStatus: "community_reported",
    liveStatusSupported: false,
    reliabilityScore: 0.77,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 30, quantity: 1 },
      { connectorType: "TYPE_2", currentType: "AC", maxPowerKw: 11, quantity: 2 },
    ],
  },
  {
    externalSourceId: "pk-registry-ocean-mall-karachi",
    operatorSlug: "hubco-green-pso",
    name: "Ocean Mall Clifton EV Charger",
    address: "Khayaban-e-Iqbal, Clifton Block 9, Karachi",
    city: "Karachi",
    province: "Sindh",
    latitude: 24.8241902,
    longitude: 67.0355724,
    openingHoursSummary: "11:00 AM – 11:00 PM (Mall Hours)",
    is247: false,
    amenities: ["Mall Parking", "Security", "Dining"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://hubcogreen.com",
    verificationStatus: "verified",
    liveStatusSupported: false,
    reliabilityScore: 0.86,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 30, quantity: 1 },
      { connectorType: "TYPE_2", currentType: "AC", maxPowerKw: 22, quantity: 1 },
    ],
  },
  {
    externalSourceId: "pk-registry-dha-karachi",
    operatorSlug: "pso-ev",
    name: "PSO DHA Phase 1 Fast Charging Hub",
    address: "DHA Phase 1, Karachi",
    city: "Karachi",
    province: "Sindh",
    latitude: 24.8361827,
    longitude: 67.0703116,
    openingHoursSummary: "24/7 Fuel Forecourt",
    is247: true,
    amenities: ["Convenience Store", "Restrooms"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://psopk.com",
    verificationStatus: "verified",
    liveStatusSupported: false,
    reliabilityScore: 0.85,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 60, quantity: 2 },
    ],
  },
  {
    externalSourceId: "pk-registry-hyderabad-autobahn",
    operatorSlug: "pso-ev",
    name: "Hyderabad Autobahn Corridor EV Point",
    address: "Autobahn Road, Hyderabad",
    city: "Hyderabad",
    province: "Sindh",
    latitude: 25.3655338,
    longitude: 68.3783799,
    openingHoursSummary: "24/7 Highway Corridor",
    is247: true,
    amenities: ["Parking", "Nearby Dining"],
    dataSource: "verified_public_registry",
    sourceUrl: "https://chargepk.com",
    verificationStatus: "community_reported",
    liveStatusSupported: false,
    reliabilityScore: 0.76,
    connectors: [
      { connectorType: "CCS2", currentType: "DC", maxPowerKw: 60, quantity: 1 },
      { connectorType: "GBT_DC", currentType: "DC", maxPowerKw: 60, quantity: 1 },
    ],
  },
];
