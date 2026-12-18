import { NextRequest, NextResponse } from "next/server";

interface WeatherPoint {
  label: string;
  temperatureC: number | null;
  windKmh: number | null;
  condition: string;
}

function wmoCodeToLabel(code?: number): string {
  if (code === undefined || code === null) return "Unavailable";
  if (code === 0) return "Clear sky";
  if (code <= 3) return "Partly cloudy";
  if (code === 45 || code === 48) return "Fog / Mist";
  if (code >= 51 && code <= 67) return "Rain / Drizzle";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code >= 95) return "Thunderstorm";
  return "Cloudy";
}

/**
 * Free Open-Meteo trip weather endpoint (no API key or credit card required).
 * Accepts ?points=lat,lng,label;lat,lng,label
 */
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("points") ?? "";
  const parsed = raw
    .split(";")
    .map((part) => {
      const [latStr, lngStr, label] = part.split(",");
      const lat = Number(latStr);
      const lng = Number(lngStr);
      if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
      return { lat, lng, label: label || "Point" };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .slice(0, 5);

  if (parsed.length === 0) {
    return NextResponse.json({ weather: [] });
  }

  try {
    const lats = parsed.map((p) => p.lat.toFixed(4)).join(",");
    const lngs = parsed.map((p) => p.lng.toFixed(4)).join(",");
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}&current=temperature_2m,weather_code,wind_speed_10m`;
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) {
      return NextResponse.json({ weather: [], warning: "Weather service unavailable" });
    }
    const json = await res.json();
    const list = Array.isArray(json) ? json : [json];

    const weather: WeatherPoint[] = parsed.map((p, idx) => {
      const item = list[idx] as
        | { current?: { temperature_2m?: number; wind_speed_10m?: number; weather_code?: number } }
        | undefined;
      return {
        label: p.label,
        temperatureC: item?.current?.temperature_2m ?? null,
        windKmh: item?.current?.wind_speed_10m ?? null,
        condition: wmoCodeToLabel(item?.current?.weather_code),
      };
    });

    return NextResponse.json({ weather });
  } catch {
    return NextResponse.json({ weather: [], warning: "Weather offline" });
  }
}
