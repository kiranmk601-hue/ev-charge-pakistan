export interface PakistanCity {
  name: string;
  province: string;
  latitude: number;
  longitude: number;
  defaultZoom: number;
}

export const PAKISTAN_CITIES: PakistanCity[] = [
  { name: "All Pakistan", province: "National", latitude: 30.3753, longitude: 69.3451, defaultZoom: 6 },
  { name: "Lahore", province: "Punjab", latitude: 31.5204, longitude: 74.3587, defaultZoom: 12 },
  { name: "Karachi", province: "Sindh", latitude: 24.8607, longitude: 67.0011, defaultZoom: 12 },
  { name: "Islamabad", province: "ICT", latitude: 33.6844, longitude: 73.0479, defaultZoom: 12 },
  { name: "Rawalpindi", province: "Punjab", latitude: 33.5651, longitude: 73.0169, defaultZoom: 12 },
  { name: "Faisalabad", province: "Punjab", latitude: 31.4504, longitude: 73.135, defaultZoom: 12 },
  { name: "Multan", province: "Punjab", latitude: 30.1575, longitude: 71.5249, defaultZoom: 12 },
  { name: "Peshawar", province: "KPK", latitude: 34.0151, longitude: 71.5249, defaultZoom: 12 },
  { name: "Quetta", province: "Balochistan", latitude: 30.1798, longitude: 66.975, defaultZoom: 12 },
  { name: "Sialkot", province: "Punjab", latitude: 32.4945, longitude: 74.5229, defaultZoom: 12 },
  { name: "Gujranwala", province: "Punjab", latitude: 32.1877, longitude: 74.1945, defaultZoom: 12 },
  { name: "Hyderabad", province: "Sindh", latitude: 25.396, longitude: 68.3578, defaultZoom: 12 },
  { name: "Sukkur", province: "Sindh", latitude: 27.7052, longitude: 68.8574, defaultZoom: 12 },
  { name: "Bahawalpur", province: "Punjab", latitude: 29.3956, longitude: 71.6836, defaultZoom: 12 },
];

export const PAKISTAN_BOUNDS = {
  minLat: 23.5,
  maxLat: 37.2,
  minLng: 60.8,
  maxLng: 77.8,
};
