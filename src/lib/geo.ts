export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Computes minimum distance (in km) from a point (lat, lng) to a polyline of [lat, lng] coordinates.
 */
export function distanceToPolylineKm(
  lat: number,
  lng: number,
  polyline: Array<[number, number]>
): number {
  if (polyline.length === 0) return Infinity;
  if (polyline.length === 1) return haversineKm(lat, lng, polyline[0][0], polyline[0][1]);

  let minKm = Infinity;
  // Sample every point and segment projection in local flat approximation (accurate for <50km corridors)
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const kx = 111.32 * cosLat;
  const ky = 110.574;

  for (let i = 0; i < polyline.length - 1; i++) {
    const [aLat, aLng] = polyline[i];
    const [bLat, bLng] = polyline[i + 1];
    const ax = (aLng - lng) * kx;
    const ay = (aLat - lat) * ky;
    const bx = (bLng - lng) * kx;
    const by = (bLat - lat) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
    }
    const px = ax + t * dx;
    const py = ay + t * dy;
    const dist = Math.sqrt(px * px + py * py);
    if (dist < minKm) minKm = dist;
  }
  return minKm;
}

export function normalizeStationName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(ev|charging|station|charger|pump|petrol|pso|point|hub)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenJaccardSimilarity(a: string, b: string): number {
  const setA = new Set(normalizeStationName(a).split(" ").filter(Boolean));
  const setB = new Set(normalizeStationName(b).split(" ").filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
