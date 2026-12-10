"use client";

import { useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { countOf } from "@/lib/api";
import { coverageLabel, format } from "@/lib/format";
import { rankRoads, rankSegments, type Metric } from "@/lib/ranking";
import { focusedRoads, normalizeRoad } from "@/lib/roads";
import { CUSTOM_MAP_STYLE } from "@/lib/site";
import { Attribution } from "./attribution";
import { useDataset } from "@/lib/use-dataset";
import { useFilters } from "@/lib/use-filters";
import { useHistory } from "@/lib/use-history";
import { useStatistics } from "@/lib/use-statistics";
import { FilterCard } from "./filter-card";
import { Header } from "./header";
import { LegendCard } from "./legend-card";
import { SegmentCard } from "./segment-card";
import { BottomSheet } from "./bottom-sheet";
import { HelpButton, HelpSheet } from "./help-sheet";
import { BackButton, RoadRanking, RoadSegments } from "./ranking-panel";

const RoadMap = dynamic(
  () => import("./road-map").then((module) => module.RoadMap),
  { ssr: false },
);

const SUBJECT = { all: "events", crash: "crashes", collision: "collisions" };
const NOUN = { all: "Events", crash: "Crashes", collision: "Collisions" };

export function Explorer() {
  const dataset = useDataset();
  const { data, segments } = dataset;
  const { filters, update } = useFilters(data?.years);
  const { year, kind, road, selection } = filters;
  const { statistics, pending, error, retry } = useStatistics(data?.id, year);
  const [metric, setMetric] = useState<Metric>("total");
  const [help, setHelp] = useState(false);
  const helpButton = useRef<HTMLButtonElement>(null);
  // On a phone the sheet opens by itself once a road or segment is chosen. A tap or drag overrides that.
  const [sheetChoice, setSheetChoice] = useState<boolean | null>(null);

  const query = normalizeRoad(road);
  const roadIds = useMemo(
    () => [...new Set(segments.map((item) => item.properties.road))],
    [segments],
  );
  const focus = useMemo(() => focusedRoads(query, roadIds), [query, roadIds]);
  const segment = segments.find((item) => item.id === selection);
  const history = useHistory(data?.id, segment?.id ?? "");
  const items = useMemo(
    () =>
      segments.map((item) => {
        const stats = statistics.get(item.id);
        return {
          id: item.id,
          road: item.properties.road,
          name: item.properties.name,
          lengthKm: item.properties.length_km,
          count: countOf(stats, kind),
          years: stats?.years_counted ?? 1,
        };
      }),
    [segments, statistics, kind],
  );
  const searchable = useMemo(
    () =>
      segments.map((item) => ({
        id: item.id,
        name: item.properties.name,
        road: item.properties.road,
      })),
    [segments],
  );
  const exactRoad = roadIds.includes(query) ? query : "";
  const roadRows = useMemo(
    () =>
      rankRoads(
        items.filter((item) => !query || focus.has(item.road)),
        metric,
      ),
    [items, query, focus, metric],
  );
  const roadItems = useMemo(
    () => items.filter((item) => item.road === exactRoad),
    [items, exactRoad],
  );
  const segmentRows = useMemo(
    () => rankSegments(roadItems, metric),
    [roadItems, metric],
  );
  const total = useMemo(() => {
    let sum = 0;
    for (const item of segments) {
      if (query && !focus.has(item.properties.road)) continue;
      sum += countOf(statistics.get(item.id), kind) ?? 0;
    }
    return sum;
  }, [segments, statistics, kind, query, focus]);

  const sheetOpen = sheetChoice ?? Boolean(selection || exactRoad);
  const go = (next: Partial<typeof filters>) => {
    update(next);
    // Open the sheet for a new choice, but never fight a sheet the user collapsed.
    if ((next.selection || next.road) && sheetChoice === null)
      setSheetChoice(true);
  };
  // The logo returns to the clean start, as if the page had just been opened.
  const goHome = () => {
    update({ year: "all", kind: "all", road: "", selection: "" });
    setMetric("total");
    setSheetChoice(null);
    setHelp(false);
  };
  const select = (id: string) => {
    const chosen = segments.find((item) => item.id === id);
    go({ selection: id, road: chosen?.properties.road ?? road });
  };
  // On the map the first click picks the whole road. A click on the road already open picks that segment.
  const pickOnMap = (id: string) => {
    const chosen = segments.find((item) => item.id === id);
    if (!chosen || chosen.properties.road === exactRoad) select(id);
    else go({ road: chosen.properties.road, selection: "" });
  };
  const subject = SUBJECT[kind];
  const period = data
    ? year === "all"
      ? coverageLabel(data.years)
      : String(year)
    : "";

  return (
    <main
      className="explorer"
      data-sheet={sheetOpen ? "open" : "peek"}
      data-named={segment || exactRoad ? "" : undefined}
    >
      <Header onHome={goHome} />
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
          onSelect={pickOnMap}
        />
      </section>
      {!CUSTOM_MAP_STYLE && <Attribution />}
      {data ? (
        <>
          <FilterCard
            data={data}
            filters={filters}
            onChange={update}
            roads={roadIds}
            segments={searchable}
            onPickRoad={(value) => go({ road: value, selection: "" })}
            onPickSegment={select}
            onClear={() => update({ road: "", selection: "" })}
            total={{
              value: total,
              caption: `${subject}${exactRoad ? " on " + exactRoad : ""}, ${period}`,
            }}
            segmentCount={query ? null : segments.length}
            segmentName={segment?.properties.name}
          />
          <LegendCard bands={data.legends[kind] ?? []} kind={kind} />
          <BottomSheet
            open={sheetOpen}
            onOpenChange={setSheetChoice}
            action={segment || exactRoad ? "Details" : "Ranking"}
            back={
              segment
                ? {
                    label: `Back to ${segment.properties.road} segments`,
                    onClick: () =>
                      update({ selection: "", road: segment.properties.road }),
                  }
                : exactRoad
                  ? {
                      label: "Back to ranking",
                      onClick: () => update({ road: "", selection: "" }),
                    }
                  : undefined
            }
            peek={
              <>
                <strong>
                  {format.format(
                    segment
                      ? (countOf(statistics.get(segment.id), kind) ?? 0)
                      : total,
                  )}
                </strong>
                <span>
                  {subject}, {period}
                  {!query && !segment && !exactRoad
                    ? ` · ${format.format(segments.length)} segments`
                    : ""}
                </span>
                {(segment || exactRoad) && (
                  <span className="peek-name">
                    {segment ? segment.properties.name : exactRoad}
                  </span>
                )}
              </>
            }
          >
            {segment ? (
              <>
                <BackButton
                  label={`${segment.properties.road} segments`}
                  onClick={() =>
                    update({
                      selection: "",
                      road: segment.properties.road,
                    })
                  }
                />
                <SegmentCard
                  segment={segment}
                  stats={statistics.get(segment.id)}
                  edition={data.traffic_edition}
                  year={year}
                  years={data.years}
                  kind={kind}
                  pending={pending}
                  history={{
                    data: history.history,
                    error: history.error,
                  }}
                />
              </>
            ) : exactRoad ? (
              <RoadSegments
                key={exactRoad}
                road={exactRoad}
                km={roadItems.reduce((sum, item) => sum + item.lengthKm, 0)}
                events={total}
                rows={segmentRows}
                metric={metric}
                onMetric={setMetric}
                onBack={() => update({ road: "", selection: "" })}
                onOpen={select}
                state={{ pending, failed: error, onRetry: retry }}
              />
            ) : (
              <RoadRanking
                rows={roadRows}
                metric={metric}
                onMetric={setMetric}
                subtitle={`${NOUN[kind]}, ${period}`}
                query={query}
                onOpen={(value) => go({ road: value, selection: "" })}
                onClear={() => update({ road: "", selection: "" })}
                state={{ pending, failed: error, onRetry: retry }}
              />
            )}
          </BottomSheet>
          <HelpButton ref={helpButton} onClick={() => setHelp(true)} />
          {help && (
            <HelpSheet
              bands={data.legends[kind] ?? []}
              kind={kind}
              onClose={() => {
                setHelp(false);
                helpButton.current?.focus({ preventScroll: true });
              }}
            />
          )}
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
