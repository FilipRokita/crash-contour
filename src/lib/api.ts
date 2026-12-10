import type { components } from "./api-schema";

export type Manifest = components["schemas"]["Manifest"];
export type SegmentCollection = components["schemas"]["GeometryCollection"];
export type RoadSegment = components["schemas"]["Feature"];
export type AnnualResult = components["schemas"]["AnnualResult"];
export type ComparisonYear = components["schemas"]["ComparisonYear"];
export type SegmentHistory = components["schemas"]["SegmentHistory"];
export type PeriodSummary = components["schemas"]["PeriodSummary"];
export type EventKind = "crash" | "collision";
/** What the map counts: one event kind, or both added together. */
export type View = EventKind | "all";

export function countOf(stats: AnnualResult | undefined, view: View) {
  const value =
    view === "crash"
      ? stats?.crashes
      : view === "collision"
        ? stats?.collisions
        : stats?.total;
  return value ?? null;
}

export function colorOf(stats: AnnualResult | undefined, view: View) {
  const color =
    view === "crash"
      ? stats?.crash_color
      : view === "collision"
        ? stats?.collision_color
        : stats?.total_color;
  return color ?? "#a9b8cf";
}

export async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch("/api/" + path, { signal });
  if (!response.ok) throw new Error("Data request failed");
  return response.json() as Promise<T>;
}
