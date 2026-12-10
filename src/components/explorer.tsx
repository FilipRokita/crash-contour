"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { countOf } from "@/lib/api";
import { coverageLabel } from "@/lib/format";
import { focusedRoads, normalizeRoad } from "@/lib/roads";
import { useDataset } from "@/lib/use-dataset";
import { useFilters } from "@/lib/use-filters";
import { useStatistics } from "@/lib/use-statistics";
import { FilterCard } from "./filter-card";
import { Header } from "./header";
import { LegendCard } from "./legend-card";
import { SegmentCard } from "./segment-card";
import { BackButton, SegmentList } from "./side-panel";

const RoadMap = dynamic(
  () => import("./road-map").then((module) => module.RoadMap),
  { ssr: false },
);
const PAGE_SIZE = 40;

export function Explorer() {
  const dataset = useDataset();
  const { data, segments } = dataset;
  const { filters, update } = useFilters(data?.years);
  const { year, kind, road, selection } = filters;
  const { statistics, pending, error, retry } = useStatistics(data?.id, year);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const query = normalizeRoad(road);
  const roadIds = useMemo(
    () => [...new Set(segments.map((item) => item.properties.road))],
    [segments],
  );
  const focus = useMemo(() => focusedRoads(query, roadIds), [query, roadIds]);
  const segment = segments.find((item) => item.id === selection);
  const visible = useMemo(
    () => segments.filter((item) => !query || focus.has(item.properties.road)),
    [segments, query, focus],
  );
  const total = useMemo(() => {
    let sum = 0;
    for (const item of segments) {
      if (query && !focus.has(item.properties.road)) continue;
      sum += countOf(statistics.get(item.id), kind) ?? 0;
    }
    return sum;
  }, [segments, statistics, kind, query, focus]);

  const select = (id: string) => {
    const chosen = segments.find((item) => item.id === id);
    update({ selection: id, road: chosen?.properties.road ?? road });
  };
  const subject = { all: "events", crash: "crashes", collision: "collisions" }[
    kind
  ];

  return (
    <main className="explorer">
      <Header floating />
      <h1 className="sr-only">Road safety in Poland</h1>
      <section
        className="map-panel"
        aria-label="Road safety map"
        aria-busy={dataset.loading || pending}
      >
        <RoadMap
          segments={segments}
          statistics={statistics}
          kind={kind}
          selection={selection}
          focus={focus}
          onSelect={select}
        />
      </section>
      {data ? (
        <>
          <FilterCard
            data={data}
            filters={filters}
            onChange={update}
            onSearch={(text) => {
              setLimit(PAGE_SIZE);
              update({ road: text, selection: "" });
            }}
            total={{
              value: total,
              caption: `${subject}, ${year === "all" ? coverageLabel(data.years) : year}`,
            }}
            segmentCount={query ? null : segments.length}
          />
          <LegendCard bands={data.legends[kind] ?? []} kind={kind} />
          <aside className="panel glass" aria-label="Ranking and segment">
            {segment ? (
              <>
                <BackButton
                  label="Segments"
                  onClick={() => update({ selection: "" })}
                />
                <SegmentCard
                  segment={segment}
                  stats={statistics.get(segment.id)}
                  edition={data.traffic_edition}
                  year={year}
                  years={data.years}
                  kind={kind}
                  pending={pending}
                />
              </>
            ) : (
              <SegmentList
                segments={visible}
                statistics={statistics}
                kind={kind}
                selection={selection}
                error={error}
                onRetry={retry}
                onSelect={select}
                limit={limit}
                onMore={() => setLimit(limit + PAGE_SIZE)}
              />
            )}
          </aside>
        </>
      ) : (
        <div className="empty status glass" role="status">
          {dataset.loading ? (
            "Loading road data…"
          ) : dataset.error ? (
            <>
              <p>Road data is temporarily unavailable.</p>
              <button onClick={dataset.retry}>Try again</button>
            </>
          ) : (
            "No dataset has been loaded yet."
          )}
        </div>
      )}
    </main>
  );
}
