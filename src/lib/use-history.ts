"use client";

import { useEffect, useState } from "react";
import { read, type SegmentHistory } from "@/lib/api";

/** Counts per year for one segment. Fetched only while a segment is open. */
export function useHistory(dataset: string | undefined, segment: string) {
  const key = dataset && segment ? `${dataset}/${segment}` : "";
  const [loaded, setLoaded] = useState<{
    key: string;
    history: SegmentHistory;
  } | null>(null);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    read<SegmentHistory>(
      "datasets/" + dataset + "/segments/" + segment + "/history",
      controller.signal,
    )
      .then((history) => setLoaded({ key, history }))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(key);
      });
    return () => controller.abort();
  }, [key, dataset, segment]);

  const history = loaded?.key === key ? loaded.history : null;
  const error = !!key && failed === key;
  return { history, error };
}
