"use client";

import { useEffect, useState } from "react";
import {
  read,
  type Manifest,
  type RoadSegment,
  type SegmentCollection,
} from "@/lib/api";

type State = {
  data: Manifest | null;
  segments: RoadSegment[];
  error: boolean;
  loading: boolean;
};

export function useDataset() {
  const [state, setState] = useState<State>({
    data: null,
    segments: [],
    error: false,
    loading: true,
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const manifest = await read<Manifest | null>(
          "dataset",
          controller.signal,
        );
        if (!manifest) {
          setState({ data: null, segments: [], error: false, loading: false });
          return;
        }
        const geometry = await read<SegmentCollection>(
          "datasets/" + manifest.id + "/segments",
          controller.signal,
        );
        setState({
          data: manifest,
          segments: geometry.features,
          error: false,
          loading: false,
        });
      } catch {
        if (!controller.signal.aborted)
          setState({ data: null, segments: [], error: true, loading: false });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
