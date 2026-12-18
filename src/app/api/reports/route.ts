import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";

const ReportSchema = z.object({
  stationId: z.string().min(1),
  reportType: z.enum([
    "wrong_location",
    "wrong_status",
    "wrong_price",
    "out_of_service",
    "duplicate",
    "missing_info",
  ]),
  description: z.string().min(5).max(800),
  reportedStatus: z.string().max(40).optional().nullable(),
  reporterEmail: z.string().email().optional().nullable(),
});

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(`report:${getClientIdentifier(request)}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many reports submitted. Please wait." }, { status: 429 });
  }

  try {
    const body = await request.json();
    const parsed = ReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid report details", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const user = await getCurrentUser();
    const db = await getDb();
    const id = `rep-${crypto.randomUUID()}`;

    await db.query(
      `INSERT INTO user_reports (
        id, station_id, user_id, reporter_email, report_type, description, reported_status, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'open')`,
      [
        id,
        parsed.data.stationId,
        user?.id ?? null,
        parsed.data.reporterEmail ?? user?.email ?? null,
        parsed.data.reportType,
        parsed.data.description,
        parsed.data.reportedStatus ?? null,
      ]
    );

    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit report" },
      { status: 500 }
    );
  }
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ reports: [] });

  const db = await getDb();
  const res = await db.query<{
    id: string;
    station_id: string;
    station_name: string;
    station_city: string;
    report_type: string;
    description: string;
    reported_status: string | null;
    status: string;
    created_at: string;
  }>(
    `SELECT r.*, s.name AS station_name, s.city AS station_city
     FROM user_reports r
     JOIN charging_stations s ON s.id = r.station_id
     WHERE r.user_id = $1
     ORDER BY r.created_at DESC`,
    [user.id]
  );

  return NextResponse.json({
    reports: res.rows.map((r) => ({
      id: r.id,
      stationId: r.station_id,
      stationName: r.station_name,
      stationCity: r.station_city,
      reportType: r.report_type,
      description: r.description,
      reportedStatus: r.reported_status,
      status: r.status,
      createdAt: r.created_at,
    })),
  });
}
