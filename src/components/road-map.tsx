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
import { CUSTOM_MAP_STYLE } from "@/lib/site";
import {
  colorOf,
  countOf,
  type AnnualResult,
  type RoadSegment,
  type View,
} from "@/lib/api";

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

// Labels that only add noise under the colored roads: regions, small places and road names.
const NOISY_LABELS =
  /^(place_(state|suburb|village)|highway_name|water_name|road_oneway)/;

/** Dim the basemap labels so the data is the loudest thing on the map. Works on any style by layer type. */
function quietBasemap(map: MapLibreMap) {
  for (const layer of map.getStyle().layers) {
    if (layer.type !== "symbol") continue;
    if (NOISY_LABELS.test(layer.id))
      map.setLayoutProperty(layer.id, "visibility", "none");
    else map.setPaintProperty(layer.id, "text-opacity", 0.7);
  }
}

/** Keep fitted roads clear of the floating panels. */
function fitPadding(width: number, height: number) {
  return width >= 1024
    ? { top: 84, left: 348, right: 368, bottom: 64 }
    : { top: 130, left: 24, right: 24, bottom: Math.round(height * 0.55) + 16 };
}

export function RoadMap({
  segments,
  statistics,
  kind,
  selection,
  focus,
  onSelect,
}: {
  segments: RoadSegment[];
  statistics: Map<string, AnnualResult>;
  kind: View;
  selection: string;
  /** Roads kept bright. Empty means every road is. */
  focus: ReadonlySet<string>;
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
    // The default style's credit is a fixed line on the page. A custom style brings its own.
    if (CUSTOM_MAP_STYLE) {
      const phone = container.current.clientWidth < 1024;
      instance.addControl(
        new AttributionControl({ compact: phone }),
        phone ? "bottom-left" : "bottom-right",
      );
    }
    instance.once("error", () => {
      if (!instance.getSource(SOURCE)) setUnavailable(true);
    });
    instance.once("load", () => {
      setUnavailable(false);
      quietBasemap(instance);
      instance.addSource(SOURCE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      instance.addLayer({
        id: "road-outline",
        type: "line",
        source: SOURCE,
        filter: ["!=", ["get", "na"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#0a0f14",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 2.5, 11, 8],
        },
      });
      instance.addLayer({
        id: "road-color",
        type: "line",
        source: SOURCE,
        filter: ["!=", ["get", "na"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.4, 11, 5],
          "line-opacity": ["get", "opacity"],
        },
      });
      // No reliable count: a thin dashed line, so it never reads as a real zero.
      instance.addLayer({
        id: "road-missing",
        type: "line",
        source: SOURCE,
        filter: ["==", ["get", "na"], true],
        layout: { "line-join": "round", "line-cap": "butt" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.9, 11, 2.4],
          "line-dasharray": [3, 2],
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
        const color = colorOf(stats, kind);
        const missing = countOf(stats, kind) === null;
        return {
          type: "Feature",
          geometry: segment.geometry,
          properties: {
            id: segment.id,
            color,
            na: missing,
            opacity:
              !focus.size ||
              focus.has(segment.properties.road) ||
              segment.id === selection
                ? 1
                : 0.18,
            selected: segment.id === selection,
          },
        };
      }),
    });
  }, [ready, segments, statistics, kind, selection, focus]);

  const hadFocus = useRef(false);
  useEffect(() => {
    if (!ready) return;
    if (!focus.size && !selection) {
      // Back to the ranking (or the logo): show the whole country again.
      if (hadFocus.current)
        map.current?.fitBounds(POLAND_VIEW, {
          padding: fitPadding(
            container.current?.clientWidth ?? 0,
            container.current?.clientHeight ?? 0,
          ),
          duration: 550,
        });
      hadFocus.current = false;
      return;
    }
    hadFocus.current = true;
    const selected = segments.find((segment) => segment.id === selection);
    const target = selected
      ? [selected]
      : segments.filter((segment) => focus.has(segment.properties.road));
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
        padding: fitPadding(
          container.current?.clientWidth ?? 0,
          container.current?.clientHeight ?? 0,
        ),
        maxZoom: 10,
        duration: 550,
      });
  }, [ready, segments, selection, focus]);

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
                padding: fitPadding(
                  container.current?.clientWidth ?? 0,
                  container.current?.clientHeight ?? 0,
                ),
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
