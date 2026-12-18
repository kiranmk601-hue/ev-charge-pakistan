import { NextRequest, NextResponse } from "next/server";
import { geocodeLocation } from "@/lib/routing";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const rl = checkRateLimit(`geocode:${getClientIdentifier(request)}`, 45, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Geocoding rate limit exceeded" }, { status: 429 });
  }

  const q = request.nextUrl.searchParams.get("q") ?? "";
  if (q.trim().length < 2) {
    return NextResponse.json({ results: [] });
  }

  const data = await geocodeLocation(q);
  return NextResponse.json(data);
}
