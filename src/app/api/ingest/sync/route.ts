import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { runIngestionAdapters } from "@/lib/adapters/ingest-service";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");
  const hasValidCron =
    Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;

  if (!hasValidCron && (!user || user.role !== "admin")) {
    return NextResponse.json(
      { error: "Admin session or CRON_SECRET required to trigger ingestion" },
      { status: 403 }
    );
  }

  let adapters: string[] | undefined;
  try {
    const body = (await request.json()) as { adapters?: string[] };
    adapters = body.adapters;
  } catch {
    adapters = undefined;
  }

  const summaries = await runIngestionAdapters(adapters);
  return NextResponse.json({
    ok: true,
    syncedAt: new Date().toISOString(),
    summaries,
  });
}
