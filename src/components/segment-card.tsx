import { Gauge, Route } from "lucide-react";
import {
  countOf,
  type AnnualResult,
  type RoadSegment,
  type SegmentHistory,
  type View,
} from "@/lib/api";
import { decimal, format } from "@/lib/format";
import type { YearFilter } from "@/lib/use-statistics";

const NOUN = { all: "events", crash: "crashes", collision: "collisions" };
/** Crashes are rare, so their slice of the split bar never shrinks below this. */
const MIN_CRASH_WIDTH = 12;
const BAR_HEIGHT = 56;

type YearValue = { year: number; value: number | null };

function historyValues(
  history: SegmentHistory,
  years: number[],
  kind: View,
): YearValue[] {
  const byYear = new Map(history.years.map((item) => [item.year, item]));
  return years.map((year) => {
    const item = byYear.get(year);
    const value = item
      ? kind === "crash"
        ? item.crashes
        : kind === "collision"
          ? item.collisions
          : item.total
      : null;
    return { year, value: value ?? null };
  });
}

function YearBars({
  values,
  noun,
  highlight,
}: {
  values: YearValue[];
  noun: string;
  highlight: YearFilter;
}) {
  const top = Math.max(1, ...values.map((item) => item.value ?? 0));
  return (
    <ol className="year-bars" aria-label={`${noun} per year`}>
      {values.map(({ year, value }) => {
        const label =
          value === null
            ? `${year}: no reliable count`
            : `${year}: ${format.format(value)} ${noun}`;
        return (
          <li
            key={year}
            aria-label={label}
            data-active={highlight === year || undefined}
          >
            <span className="year-value">
              {value === null ? "n/a" : format.format(value)}
            </span>
            <span className="year-bar">
              <span
                className={value === null ? "missing" : undefined}
                style={
                  value === null
                    ? undefined
                    : { height: Math.max(2, (value / top) * BAR_HEIGHT) }
                }
              />
            </span>
            <span className="year-label">{year}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function SegmentCard({
  segment,
  stats,
  edition,
  year,
  years,
  kind,
  pending,
  history,
}: {
  segment: RoadSegment;
  stats?: AnnualResult;
  edition: string;
  year: YearFilter;
  years: number[];
  kind: View;
  pending: boolean;
  history: { data: SegmentHistory | null; error: boolean };
}) {
  const { aadt, road, name, length_km: length } = segment.properties;
  const crashes = countOf(stats, "crash");
  const collisions = countOf(stats, "collision");
  const value = countOf(stats, kind);
  const counted = year === "all" ? (stats?.years_counted ?? 0) : 1;
  const noun = NOUN[kind];
  const perYear = value !== null && counted > 0 ? value / counted : null;
  const showSplit =
    kind === "all" && crashes !== null && collisions !== null && value;
  const crashShare = showSplit ? (crashes / value) * 100 : 0;
  return (
    <section className="detail" aria-label="Selected segment">
      <div className="detail-heading">
        <span className="road-badge">{road}</span>
        <span>
          <Route size={14} /> {decimal.format(length)} km
        </span>
      </div>
      <h2>{name}</h2>
      {pending ? (
        <p role="status">Loading data…</p>
      ) : value === null ? (
        <>
          <div className="big-number">
            <strong>n/a</strong>
          </div>
          <p>
            The police data shows no {noun} in{" "}
            {year === "all" ? "those years" : "that year"}, and the survey
            cannot confirm the road was covered. This is not the same as zero.
          </p>
        </>
      ) : (
        <>
          <div className="big-number">
            <strong>{format.format(value)}</strong>
            <span>
              {noun} in{" "}
              {year === "all"
                ? `${counted} ${counted === 1 ? "year" : "years"}`
                : year}
              {year === "all" && perYear !== null && (
                <>
                  <br />
                  <b>{decimal.format(perYear)} a year on average</b>
                </>
              )}
              {perYear !== null && length > 0 && (
                <>
                  <br />
                  {decimal.format(perYear / length)}{" "}
                  {year === "all" ? "a year per km" : "per km"}
                </>
              )}
            </span>
          </div>
          {showSplit && (
            <div className="split">
              <div className="split-bar" aria-hidden="true">
                <span className="collisions" style={{ flex: 1 }} />
                <span
                  className="crashes"
                  style={{
                    flex: "0 0 auto",
                    width: `max(${MIN_CRASH_WIDTH}px, ${crashShare}%)`,
                  }}
                />
              </div>
              <div className="split-legend">
                <span>
                  <i className="collisions" />
                  <b>{format.format(collisions)}</b> collisions
                </span>
                <span>
                  <i className="crashes" />
                  <b>{format.format(crashes)}</b> crashes (
                  {decimal.format(crashShare)}%)
                </span>
              </div>
            </div>
          )}
          {counted > 0 && year === "all" && counted < years.length && (
            <p>
              Counted over {counted} of {years.length} years with a reliable
              count.
            </p>
          )}
        </>
      )}
      <div className="year-section">
        <h3>{kind === "all" ? "Events" : NOUN[kind]} per year</h3>
        {history.data ? (
          <YearBars
            values={historyValues(history.data, years, kind)}
            noun={noun}
            highlight={year}
          />
        ) : history.error ? (
          <p>Could not load the yearly values.</p>
        ) : (
          <div className="year-skeleton" aria-busy="true" />
        )}
      </div>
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
