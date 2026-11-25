import type { components } from "./api-schema";

export type Manifest = components["schemas"]["Manifest"];
export type SegmentCollection = components["schemas"]["GeometryCollection"];
export type RoadSegment = components["schemas"]["Feature"];
export type AnnualResult = components["schemas"]["AnnualResult"];
export type ComparisonYear = components["schemas"]["ComparisonYear"];
export type EventKind = components["schemas"]["EventKind"];

export async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch("/api/" + path, { signal });
  if (!response.ok) throw new Error("Data request failed");
  return response.json() as Promise<T>;
}
