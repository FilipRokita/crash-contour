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

const MAX_ROADS = 5;
const MAX_SEGMENTS = 6;

export type Suggestions = {
  roads: string[];
  segments: { id: string; name: string; road: string }[];
};

/** What the search offers for a text: roads that start with it, segments whose name contains it. */
export function suggest(
  text: string,
  roads: readonly string[],
  segments: readonly { id: string; name: string; road: string }[],
): Suggestions {
  const road = normalizeRoad(text);
  const name = text.trim().toLowerCase();
  return {
    roads: road
      ? roads
          .filter((id) => id.startsWith(road))
          .sort((a, b) => Number(b === road) - Number(a === road))
          .slice(0, MAX_ROADS)
      : [],
    segments:
      name.length >= 2
        ? segments
            .filter((item) => item.name.toLowerCase().includes(name))
            .slice(0, MAX_SEGMENTS)
        : [],
  };
}
