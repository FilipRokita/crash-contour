/** "dk 94" and "DK94" both mean road 94. */
export function normalizeRoad(text: string) {
  return text.toUpperCase().replace(/\s+/g, "").replace(/^DK/, "");
}

/** The roads a search text points at: one exact road, else every road that starts with it. */
export function focusedRoads(query: string, roads: readonly string[]) {
  if (!query) return new Set<string>();
  if (roads.includes(query)) return new Set([query]);
  return new Set(roads.filter((road) => road.startsWith(query)));
}
