export type Metric = "total" | "perKm";

/** One segment with the count for the chosen view. `count` is null when no reliable count exists. */
export type RankInput = {
  id: string;
  road: string;
  name: string;
  lengthKm: number;
  count: number | null;
  /** Years the count covers: 1 for a single year, more for the all-years summary. */
  years: number;
};

export type RoadRow = {
  road: string;
  segments: number;
  /** Length of every segment of the road, counted or not. */
  km: number;
  /** Sum of the reliable counts. */
  total: number;
  /** Events per km a year over the segments with a reliable count. */
  perKm: number | null;
};

export type SegmentRow = {
  id: string;
  name: string;
  lengthKm: number;
  count: number | null;
  perKm: number | null;
};

/** Shorter segments give a noisy rate, so they are not ranked per km. */
export const MIN_PER_KM_LENGTH = 2;

const collator = new Intl.Collator("en", { numeric: true });

function yearly(item: RankInput) {
  return item.count === null || item.years <= 0
    ? null
    : item.count / item.years;
}

export function rankRoads(items: RankInput[], metric: Metric): RoadRow[] {
  const roads = new Map<
    string,
    RoadRow & { reliableKm: number; yearly: number; reliable: number }
  >();
  for (const item of items) {
    const row = roads.get(item.road) ?? {
      road: item.road,
      segments: 0,
      km: 0,
      total: 0,
      perKm: null,
      reliableKm: 0,
      yearly: 0,
      reliable: 0,
    };
    row.segments += 1;
    row.km += item.lengthKm;
    const perYear = yearly(item);
    if (perYear !== null) {
      row.total += item.count!;
      row.yearly += perYear;
      row.reliableKm += item.lengthKm;
      row.reliable += 1;
    }
    roads.set(item.road, row);
  }
  // A road with no reliable segment has nothing to rank, so it is left out instead of shown as 0.
  const rows = [...roads.values()]
    .filter((row) => row.reliable > 0)
    .map((row): RoadRow => ({
      road: row.road,
      segments: row.segments,
      km: row.km,
      total: row.total,
      perKm: row.reliableKm > 0 ? row.yearly / row.reliableKm : null,
    }));
  const value = (row: RoadRow) => (metric === "total" ? row.total : row.perKm);
  return rows
    .filter((row) => value(row) !== null)
    .sort((a, b) => value(b)! - value(a)! || collator.compare(a.road, b.road));
}

export function rankSegments(items: RankInput[], metric: Metric): SegmentRow[] {
  const rows = items.map((item) => {
    const perYear = yearly(item);
    return {
      id: item.id,
      name: item.name,
      lengthKm: item.lengthKm,
      count: item.count,
      perKm:
        perYear !== null && item.lengthKm >= MIN_PER_KM_LENGTH
          ? perYear / item.lengthKm
          : null,
    };
  });
  if (metric === "perKm")
    return rows
      .filter((row) => row.perKm !== null)
      .sort((a, b) => b.perKm! - a.perKm!);
  // Array.sort is stable, so ties keep the order of the input. No reliable count goes last.
  return rows.sort((a, b) => (b.count ?? -1) - (a.count ?? -1));
}
