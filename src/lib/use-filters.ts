"use client";

import { useCallback, useEffect, useState } from "react";
import type { View } from "@/lib/api";
import type { YearFilter } from "@/lib/use-statistics";

export type Filters = {
  year: YearFilter;
  kind: View;
  road: string;
  selection: string;
};

const DEFAULTS: Filters = { year: "all", kind: "all", road: "", selection: "" };

function fromLocation(years: number[]): Filters {
  const params = new URLSearchParams(window.location.search);
  const candidate = Number(params.get("year"));
  const kind = params.get("kind");
  return {
    year: years.includes(candidate) ? candidate : "all",
    kind: kind === "crash" || kind === "collision" ? kind : "all",
    road: params.get("road") ?? "",
    selection: params.get("segment") ?? "",
  };
}

function toLocation(values: Filters) {
  const params = new URLSearchParams();
  if (values.year !== "all") params.set("year", String(values.year));
  if (values.kind !== "all") params.set("kind", values.kind);
  if (values.road) params.set("road", values.road);
  if (values.selection) params.set("segment", values.selection);
  const suffix = params.size ? "?" + params : "";
  window.history.replaceState(null, "", window.location.pathname + suffix);
}

/** Filter state mirrored in the URL. Starts from the link once the dataset's years are known. */
export function useFilters(years: number[] | undefined) {
  const [state, setState] = useState<{
    years?: number[];
    filters: Filters;
  }>({ filters: DEFAULTS });
  if (years && state.years !== years)
    setState({ years, filters: fromLocation(years) });

  useEffect(() => {
    if (!years) return;
    const onPop = () => setState({ years, filters: fromLocation(years) });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [years]);

  const { filters } = state;
  const ready = state.years !== undefined;
  useEffect(() => {
    if (ready) toLocation(filters);
  }, [ready, filters]);

  const update = useCallback((next: Partial<Filters>) => {
    setState((previous) => ({
      ...previous,
      filters: { ...previous.filters, ...next },
    }));
  }, []);

  return { filters, update };
}
