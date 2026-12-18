import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

const UpdateReportSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["open", "reviewing", "resolved", "dismissed"]),
});

export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin required" }, { status: 403 });
  }
  const body = await request.json();
  const parsed = UpdateReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid report status" }, { status: 400 });
  }
  const db = await getDb();
  const resolvedAt =
    parsed.data.status === "resolved" || parsed.data.status === "dismissed"
      ? new Date().toISOString()
      : null;

  await db.query(
    `UPDATE user_reports SET status = $1, reviewed_by = $2, resolved_at = $3 WHERE id = $4`,
    [parsed.data.status, user.id, resolvedAt, parsed.data.id]
  );
  return NextResponse.json({ ok: true });
}
