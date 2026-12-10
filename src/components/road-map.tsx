"use client";

import { useEffect, useRef, useState } from "react";
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  setWorkerUrl,
  type GeoJSONSource,
  type LngLatBoundsLike,
} from "maplibre-gl";
import { LocateFixed, Minus, Plus } from "lucide-react";
import type { AnnualResult, RoadSegment, EventKind } from "@/lib/api";

setWorkerUrl(
  new URL(
    "maplibre-gl/dist/maplibre-gl-worker.mjs",
    import.meta.url,
  ).toString(),
);

const POLAND_VIEW: LngLatBoundsLike = [
  [13.8, 48.6],
  [24.6, 55.5],
];
const SOURCE = "surveyed-roads";

export function RoadMap({
  segments,
  statistics,
  kind,
  selection,
  road,
  onSelect,
}: {
  segments: RoadSegment[];
  statistics: Map<string, AnnualResult>;
  kind: EventKind;
  selection: string;
  road: string;
  onSelect: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!container.current) return;
    let instance: MapLibreMap;
    try {
      instance = new MapLibreMap({
        container: container.current,
        style:
          process.env.NEXT_PUBLIC_MAP_STYLE ||
          "https://tiles.openfreemap.org/styles/dark",
        bounds: POLAND_VIEW,
        fitBoundsOptions: { padding: 24, duration: 0 },
        maxBounds: [
          [-5, 38],
          [43, 64],
        ],
        minZoom: 3,
        maxZoom: 15,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch {
      const frame = requestAnimationFrame(() => setUnavailable(true));
      return () => cancelAnimationFrame(frame);
    }
    map.current = instance;
    instance.addControl(
      new AttributionControl({ compact: true }),
      "bottom-left",
    );
    instance.once("error", () => {
      if (!instance.getSource(SOURCE)) setUnavailable(true);
    });
    instance.once("load", () => {
      setUnavailable(false);
      instance.addSource(SOURCE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      instance.addLayer({
        id: "road-outline",
        type: "line",
        source: SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#0b0b17",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 2.5, 11, 8],
        },
      });
      instance.addLayer({
        id: "road-color",
        type: "line",
        source: SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.4, 11, 5],
          "line-opacity": ["get", "opacity"],
        },
      });
      instance.addLayer({
        id: "selected-road",
        type: "line",
        source: SOURCE,
        filter: ["==", ["get", "selected"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#e0fffb", "line-width": 5 },
      });
      instance.addLayer({
        id: "road-hit",
        type: "line",
        source: SOURCE,
        paint: { "line-opacity": 0, "line-width": 16 },
      });
      instance.on("click", "road-hit", (event) => {
        // GeoJSON feature ids must be numeric, so the segment id travels as a property.
        const id = event.features?.[0]?.properties?.id;
        if (typeof id === "string") onSelectRef.current(id);
      });
      instance.on("mouseenter", "road-hit", () => {
        instance.getCanvas().style.cursor = "pointer";
      });
      instance.on("mouseleave", "road-hit", () => {
        instance.getCanvas().style.cursor = "";
      });
      setReady(true);
    });
    return () => {
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const source = map.current?.getSource<GeoJSONSource>(SOURCE);
    source?.setData({
      type: "FeatureCollection",
      features: segments.map((segment) => {
        const stats = statistics.get(segment.id);
        const color =
          (kind === "crash" ? stats?.crash_color : stats?.collision_color) ??
          "#51586c";
        return {
          type: "Feature",
          geometry: segment.geometry,
          properties: {
            id: segment.id,
            color,
            opacity:
              !road ||
              segment.properties.road.startsWith(road) ||
              segment.id === selection
                ? 1
                : 0.18,
            selected: segment.id === selection,
          },
        };
      }),
    });
  }, [ready, segments, statistics, kind, selection, road]);

  useEffect(() => {
    if (!ready || (!road && !selection)) return;
    const selected = segments.find((segment) => segment.id === selection);
    const target = selected
      ? [selected]
      : segments.filter((segment) => segment.properties.road.startsWith(road));
    const bounds = new LngLatBounds();
    for (const segment of target) {
      const geometry = segment.geometry;
      const coordinates =
        geometry.type === "LineString"
          ? geometry.coordinates
          : geometry.coordinates.flat();
      coordinates.forEach(([x, y]) => bounds.extend([x, y]));
    }
    if (!bounds.isEmpty())
      map.current?.fitBounds(bounds, {
        padding: 64,
        maxZoom: 10,
        duration: 550,
      });
  }, [ready, segments, selection, road]);

  return (
    <>
      <div
        ref={container}
        className="map-canvas"
        aria-label="Map of surveyed Polish road segments"
      />
      {unavailable ? (
        <div className="map-message" role="status">
          Map unavailable. Choose a segment from the list.
        </div>
      ) : (
        <div className="map-controls" aria-label="Map controls">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => map.current?.zoomIn()}
          >
            <Plus size={17} />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => map.current?.zoomOut()}
          >
            <Minus size={17} />
          </button>
          <button
            type="button"
            aria-label="Show all of Poland"
            onClick={() =>
              map.current?.fitBounds(POLAND_VIEW, {
                padding: 24,
                duration: 500,
              })
            }
          >
            <LocateFixed size={17} />
          </button>
        </div>
      )}
    </>
  );
}
