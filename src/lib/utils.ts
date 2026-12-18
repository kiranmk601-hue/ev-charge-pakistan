import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(isoDate?: string | null): string {
  if (!isoDate) return "Unknown";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Unknown";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-PK", { year: "numeric", month: "short", day: "numeric" });
}

export function isDataStale(isoDate?: string | null, thresholdMinutes = 30): boolean {
  if (!isoDate) return true;
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return true;
  return Date.now() - ts > thresholdMinutes * 60 * 1000;
}

export function formatConnectorLabel(type: string): string {
  switch (type) {
    case "CCS2":
      return "CCS2 (DC)";
    case "TYPE_2":
      return "Type 2 (AC)";
    case "CHADEMO":
      return "CHAdeMO (DC)";
    case "GBT_DC":
      return "GB/T (DC)";
    case "GBT_AC":
      return "GB/T (AC)";
    case "CCS1":
      return "CCS1 (DC)";
    case "TYPE_1":
      return "Type 1 (AC)";
    default:
      return type;
  }
}
