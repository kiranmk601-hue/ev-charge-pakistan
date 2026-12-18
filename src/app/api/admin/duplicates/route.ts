import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { findDuplicateCandidates, mergeDuplicateStations } from "@/lib/stations-repo";

const MergeSchema = z.object({
  primaryId: z.string().min(1),
  duplicateId: z.string().min(1),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin required" }, { status: 403 });
  }
  const duplicates = await findDuplicateCandidates();
  return NextResponse.json({ duplicates });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin required" }, { status: 403 });
  }
  const body = await request.json();
  const parsed = MergeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid merge request" }, { status: 400 });
  }
  await mergeDuplicateStations(parsed.data.primaryId, parsed.data.duplicateId);
  return NextResponse.json({ ok: true });
}
