import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

const CreatePostSchema = z.object({
  category: z.enum(["trip_report", "question", "poll"]),
  city: z.string().min(2).max(60).default("Pakistan"),
  title: z.string().min(5).max(160),
  body: z.string().min(5).max(1200),
  pollOptions: z.array(z.string().min(1).max(80)).min(2).max(5).optional(),
});

const PatchPostSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("like"), postId: z.string().min(1) }),
  z.object({
    action: z.literal("vote"),
    postId: z.string().min(1),
    optionId: z.string().min(1),
  }),
]);

export async function GET(request: NextRequest) {
  try {
    const db = await getDb();
    const category = request.nextUrl.searchParams.get("category");
    const rows = await db.query<{
      id: string;
      author_name: string;
      category: string;
      city: string;
      title: string;
      body: string;
      poll_options: string | null;
      likes_count: number;
      created_at: string;
    }>(
      category && category !== "all"
        ? `SELECT * FROM community_posts WHERE category = $1 ORDER BY created_at DESC LIMIT 50`
        : `SELECT * FROM community_posts ORDER BY created_at DESC LIMIT 50`,
      category && category !== "all" ? [category] : []
    );

    const posts = rows.rows.map((r) => ({
      id: r.id,
      authorName: r.author_name,
      category: r.category,
      city: r.city,
      title: r.title,
      body: r.body,
      pollOptions: r.poll_options ? (JSON.parse(r.poll_options) as PollOption[]) : null,
      likesCount: Number(r.likes_count),
      createdAt: r.created_at,
    }));

    return NextResponse.json({ posts });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load community" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(`comm:${getClientIdentifier(request)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many posts. Please wait." }, { status: 429 });
  }

  const body = await request.json();
  const parsed = CreatePostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid post data", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const user = await getCurrentUser();
  const db = await getDb();
  const id = `post-${crypto.randomUUID()}`;
  const d = parsed.data;
  const pollJson =
    d.category === "poll" && d.pollOptions
      ? JSON.stringify(
          d.pollOptions.map((label, idx) => ({
            id: `opt-${idx + 1}`,
            label,
            votes: 0,
          }))
        )
      : null;

  await db.query(
    `INSERT INTO community_posts (id, user_id, author_name, category, city, title, body, poll_options, likes_count)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0)`,
    [
      id,
      user?.id ?? null,
      user?.fullName ?? "EV Driver (Guest)",
      d.category,
      d.city,
      d.title,
      d.body,
      pollJson,
    ]
  );

  return NextResponse.json({ ok: true, id }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const body = await request.json();
  const parsed = PatchPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const db = await getDb();
  if (parsed.data.action === "like") {
    await db.query(
      `UPDATE community_posts SET likes_count = likes_count + 1 WHERE id = $1`,
      [parsed.data.postId]
    );
    return NextResponse.json({ ok: true });
  }

  const { postId, optionId } = parsed.data;
  const res = await db.query<{ poll_options: string | null }>(
    `SELECT poll_options FROM community_posts WHERE id = $1`,
    [postId]
  );
  const raw = res.rows[0]?.poll_options;
  if (!raw) {
    return NextResponse.json({ error: "Poll not found" }, { status: 404 });
  }
  const options = (JSON.parse(raw) as PollOption[]).map((o) =>
    o.id === optionId ? { ...o, votes: o.votes + 1 } : o
  );
  await db.query(`UPDATE community_posts SET poll_options = $1 WHERE id = $2`, [
    JSON.stringify(options),
    postId,
  ]);

  return NextResponse.json({ ok: true, pollOptions: options });
}
