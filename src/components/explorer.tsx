"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowDownUp,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Gauge,
  Layers3,
  MapPin,
  Route,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  read,
  type AnnualResult,
  type ComparisonYear,
  type EventKind,
  type Manifest,
  type RoadSegment,
  type SegmentCollection,
} from "@/lib/api";

const RoadMap = dynamic(
  () => import("./road-map").then((module) => module.RoadMap),
  { ssr: false },
);
const format = new Intl.NumberFormat("en-GB");
const decimal = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const PAGE_SIZE = 40;

type Filters = {
  year: number;
  kind: EventKind;
  road: string;
  selection: string;
};
type RequestState = {
  data: Manifest | null;
  segments: RoadSegment[];
  error: boolean;
  loading: boolean;
};

function fromLocation(years: number[]): Filters {
  const params = new URLSearchParams(window.location.search);
  const candidate = Number(params.get("year"));
  return {
    year: years.includes(candidate) ? candidate : (years.at(-1) ?? 0),
    kind: params.get("kind") === "collision" ? "collision" : "crash",
    road: params.get("road") ?? "",
    selection: params.get("segment") ?? "",
  };
}

function coverageLabel(years: number[]) {
  if (years.length < 2) return years.join("");
  const minimum = years[0];
  const maximum = years.at(-1)!;
  return maximum - minimum + 1 === years.length
    ? [minimum, maximum].join("–")
    : years.join(", ");
}

function count(stats: AnnualResult | undefined, kind: EventKind) {
  const value = kind === "crash" ? stats?.crashes : stats?.collisions;
  return value || (stats?.verified ? 0 : null);
}

export function Explorer() {
  const [request, setRequest] = useState<RequestState>({
    data: null,
    segments: [],
    error: false,
    loading: true,
  });
  const [filters, setFilters] = useState<Filters>({
    year: 0,
    kind: "crash",
    road: "",
    selection: "",
  });
  const [annual, setAnnual] = useState<ComparisonYear | null>(null);
  const [annualError, setAnnualError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [sorted, setSorted] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const manifest = await read<Manifest | null>(
          "dataset",
          controller.signal,
        );
        if (!manifest) {
          setRequest({
            data: null,
            segments: [],
            error: false,
            loading: false,
          });
          return;
        }
        const geometry = await read<SegmentCollection>(
          "datasets/" + manifest.id + "/segments",
          controller.signal,
        );
        setFilters(fromLocation(manifest.years));
        setRequest({
          data: manifest,
          segments: geometry.features,
          error: false,
          loading: false,
        });
      } catch {
        if (!controller.signal.aborted)
          setRequest({ data: null, segments: [], error: true, loading: false });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  const id = request.data?.id;
  const { year, kind, road, selection } = filters;
  useEffect(() => {
    if (!id || !year) return;
    const controller = new AbortController();
    read<ComparisonYear>("datasets/" + id + "/years/" + year, controller.signal)
      .then(setAnnual)
      .catch(() => {
        if (!controller.signal.aborted) setAnnualError(true);
      });
    return () => controller.abort();
  }, [id, year, attempt]);

  useEffect(() => {
    if (!request.data) return;
    const onPop = () => {
      setAnnualError(false);
      setFilters(fromLocation(request.data!.years));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [request.data]);

  const update = useCallback(
    (next: Partial<Filters>) => {
      const values = { ...filters, ...next };
      setFilters(values);
      if (next.year !== undefined) setAnnualError(false);
      const params = new URLSearchParams();
      if (values.year) params.set("year", String(values.year));
      if (values.kind !== "crash") params.set("kind", values.kind);
      if (values.road) params.set("road", values.road);
      if (values.selection) params.set("segment", values.selection);
      const suffix = params.size ? "?" + params : "";
      window.history.replaceState(null, "", window.location.pathname + suffix);
    },
    [filters],
  );

  const statistics = useMemo(() => {
    const results =
      annual?.year === year && annual.dataset === id ? annual.statistics : [];
    return new Map(results.map((stats) => [stats.segment_id, stats]));
  }, [annual, id, year]);

  const normalizedRoad = road
    .trim()
    .toUpperCase()
    .replace(/^DK\s*/, "");
  const select = useCallback(
    (segment: string) => update({ selection: segment }),
    [update],
  );
  const segment = request.segments.find((item) => item.id === selection);
  const visible = useMemo(() => {
    const results = request.segments.filter(
      (item) =>
        !normalizedRoad || item.properties.road.startsWith(normalizedRoad),
    );
    if (sorted)
      results.sort(
        (a, b) =>
          (count(statistics.get(b.id), kind) ?? -1) -
          (count(statistics.get(a.id), kind) ?? -1),
      );
    return results;
  }, [request.segments, normalizedRoad, sorted, statistics, kind]);
  const legend = request.data?.legends[kind] ?? [];
  const loadPending =
    !!id && (annual?.dataset !== id || annual?.year !== year) && !annualError;

  return (
    <main className="explorer">
      <aside className="sidebar" aria-label="Road explorer">
        <div className="intro">
          <h1>
            Road safety
            <br /> in Poland<span>.</span>
          </h1>
          <p>
            Explore recorded crashes and collisions on surveyed national roads.
          </p>
        </div>
        {request.data ? (
          <>
            <div className="filters">
              <div className="field-heading">
                <label htmlFor="year">Year</label>
                <span>Data coverage: {coverageLabel(request.data.years)}</span>
              </div>
              <div className="select-field">
                <select
                  id="year"
                  value={year}
                  onChange={(event) =>
                    update({ year: Number(event.target.value) })
                  }
                >
                  {[...request.data.years].reverse().map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
                <ChevronDown size={15} />
              </div>
              <div className="event-toggle" aria-label="Event type">
                <button
                  aria-pressed={kind === "crash"}
                  onClick={() => update({ kind: "crash" })}
                >
                  Crashes
                </button>
                <button
                  aria-pressed={kind === "collision"}
                  onClick={() => update({ kind: "collision" })}
                >
                  Collisions
                </button>
              </div>
              <label className="road-search">
                <Search size={16} />
                <input
                  aria-label="Search by road number"
                  placeholder="Find a road, e.g. A4"
                  value={road}
                  onChange={(event) => {
                    setLimit(PAGE_SIZE);
                    update({ road: event.target.value });
                  }}
                />
                {road && (
                  <button
                    type="button"
                    aria-label="Clear road search"
                    onClick={() => update({ road: "" })}
                  >
                    <X size={15} />
                  </button>
                )}
              </label>
            </div>
            <div className="list-heading">
              <span>
                Road segments <b>{format.format(visible.length)}</b>
              </span>
              <button
                aria-label="Sort by assigned event count"
                aria-pressed={sorted}
                onClick={() => setSorted(!sorted)}
              >
                <ArrowDownUp size={15} />
              </button>
            </div>
            <div
              className="segment-list"
              role="region"
              tabIndex={0}
              aria-label="Road segments"
            >
              {annualError && (
                <div className="empty">
                  <p>Could not load this year.</p>
                  <button
                    onClick={() => {
                      setAnnualError(false);
                      setAttempt(attempt + 1);
                    }}
                  >
                    Try again
                  </button>
                </div>
              )}
              {!visible.length && (
                <div className="empty">No roads match this search.</div>
              )}
              {visible.slice(0, limit).map((item) => {
                const value = count(statistics.get(item.id), kind);
                return (
                  <button
                    className="segment"
                    key={item.id}
                    aria-pressed={selection === item.id}
                    onClick={() => select(item.id)}
                  >
                    <span className="road-badge">{item.properties.road}</span>
                    <span className="segment-name">{item.properties.name}</span>
                    <span className="segment-value">
                      {value === null ? "—" : format.format(value)}
                    </span>
                    <ChevronRight size={13} />
                  </button>
                );
              })}
              {visible.length > limit && (
                <button
                  className="show-more"
                  onClick={() => setLimit(limit + PAGE_SIZE)}
                >
                  Show more segments
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="empty" role="status">
            {request.loading ? (
              "Loading road data…"
            ) : request.error ? (
              <>
                <p>Road data is temporarily unavailable.</p>
                <button onClick={() => setAttempt(attempt + 1)}>
                  Try again
                </button>
              </>
            ) : (
              "No dataset has been loaded yet."
            )}
          </div>
        )}
        <div className="sidebar-footer">
          <Link href="/methodology">
            <CircleHelp size={15} /> Reading the map <ArrowUpRight size={13} />
          </Link>
        </div>
      </aside>
      <section
        className="map-panel"
        aria-label="Road safety map"
        aria-busy={request.loading || loadPending}
      >
        <RoadMap
          segments={request.segments}
          statistics={statistics}
          kind={kind}
          selection={selection}
          road={normalizedRoad}
          onSelect={select}
        />
        <div className="map-label">
          <MapPin size={15} />
          <span>Poland</span>
          {request.data?.demo && <span className="demo-label">Demo data</span>}
        </div>
        {legend.length > 0 && (
          <div className="legend">
            <strong>
              <Layers3 size={14} />
              {kind === "crash" ? "Assigned crashes" : "Assigned collisions"}
            </strong>
            <div className="legend-bands">
              {legend.map((band) => (
                <span key={band.label}>
                  <i style={{ background: band.color }} />
                  {band.label}
                </span>
              ))}
            </div>
            <span className="legend-missing">
              <i /> No reliable count
            </span>
          </div>
        )}
        {segment && (
          <SegmentDetail
            segment={segment}
            stats={statistics.get(segment.id)}
            edition={request.data!.traffic_edition}
            year={year}
            pending={loadPending}
            close={() => update({ selection: "" })}
          />
        )}
      </section>
    </main>
  );
}

function SegmentDetail({
  segment,
  stats,
  edition,
  year,
  pending,
  close,
}: {
  segment: RoadSegment;
  stats?: AnnualResult;
  edition: string;
  year: number;
  pending: boolean;
  close: () => void;
}) {
  const { aadt, road, name, length_km: length } = segment.properties;
  const crashes = count(stats, "crash");
  const collisions = count(stats, "collision");
  return (
    <section className="detail" aria-label="Selected segment">
      <div className="detail-heading">
        <span className="road-badge">{road}</span>
        <span>
          <Route size={14} /> {decimal.format(length)} km
        </span>
        <button
          aria-label="Close segment details"
          type="button"
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>
      <h2>{name}</h2>
      <p>Recorded events · {year}</p>
      <div className="detail-stats">
        <div>
          <span>Crashes</span>
          <strong>{crashes === null ? "—" : format.format(crashes)}</strong>
        </div>
        <div>
          <span>Collisions</span>
          <strong>
            {collisions === null ? "—" : format.format(collisions)}
          </strong>
        </div>
      </div>
      {pending ? (
        <p role="status">Loading this year…</p>
      ) : (
        (crashes === null || collisions === null) && (
          <p>— means no reliable count is available.</p>
        )
      )}
      {aadt && (
        <div className="traffic">
          <Gauge size={17} />
          <span>Average daily traffic · GPR {edition}</span>
          <strong>{format.format(aadt)}</strong>
        </div>
      )}
      {stats?.crash_rate != null && (
        <p>
          {decimal.format(stats.crash_rate)} crashes per 100 million vehicle-km
        </p>
      )}
      {stats?.collision_rate != null && (
        <p>
          {decimal.format(stats.collision_rate)} collisions per 100 million
          vehicle-km
        </p>
      )}
    </section>
  );
}
