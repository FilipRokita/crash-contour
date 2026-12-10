"use client";

import { useEffect, useMemo, useState } from "react";
import {
  read,
  type AnnualResult,
  type ComparisonYear,
  type PeriodSummary,
} from "@/lib/api";

export type YearFilter = number | "all";
type Loaded = { dataset: string; year: YearFilter; statistics: AnnualResult[] };

/** One year of statistics, or the all-years summary, for the active dataset. */
export function useStatistics(id: string | undefined, year: YearFilter) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  const key = `${id}:${year}:${attempt}`;

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const request =
      year === "all"
        ? read<PeriodSummary>(
            "datasets/" + id + "/summary",
            controller.signal,
          ).then(({ dataset, statistics }) => ({ dataset, year, statistics }))
        : read<ComparisonYear>(
            "datasets/" + id + "/years/" + year,
            controller.signal,
          );
    request.then(setLoaded).catch(() => {
      if (!controller.signal.aborted) setFailed(key);
    });
    return () => controller.abort();
  }, [id, year, key]);

  const statistics = useMemo(() => {
    const results =
      loaded?.year === year && loaded.dataset === id ? loaded.statistics : [];
    return new Map(results.map((stats) => [stats.segment_id, stats]));
  }, [loaded, id, year]);
  const error = failed === key;
  const pending =
    !!id && (loaded?.dataset !== id || loaded.year !== year) && !error;

  return {
    statistics,
    pending,
    error,
    retry: () => setAttempt((value) => value + 1),
  };
}
