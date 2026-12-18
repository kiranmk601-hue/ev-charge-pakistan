interface RateWindow {
  timestamps: number[];
}

const rateWindows = new Map<string, RateWindow>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAfterMs: number;
}

export function checkRateLimit(
  identifier: string,
  maxRequests = 60,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const entry = rateWindows.get(identifier) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0] ?? now;
    rateWindows.set(identifier, entry);
    return {
      allowed: false,
      remaining: 0,
      resetAfterMs: Math.max(1000, oldest + windowMs - now),
    };
  }

  entry.timestamps.push(now);
  rateWindows.set(identifier, entry);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - entry.timestamps.length),
    resetAfterMs: windowMs,
  };
}

export function getClientIdentifier(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") ?? "local-client";
}
