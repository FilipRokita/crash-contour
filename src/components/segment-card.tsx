import { Gauge, Route } from "lucide-react";
import {
  countOf,
  type AnnualResult,
  type RoadSegment,
  type View,
} from "@/lib/api";
import { coverageLabel, decimal, format } from "@/lib/format";
import type { YearFilter } from "@/lib/use-statistics";

export function SegmentCard({
  segment,
  stats,
  edition,
  year,
  years,
  kind,
  pending,
}: {
  segment: RoadSegment;
  stats?: AnnualResult;
  edition: string;
  year: YearFilter;
  years: number[];
  kind: View;
  pending: boolean;
}) {
  const { aadt, road, name, length_km: length } = segment.properties;
  const crashes = countOf(stats, "crash");
  const collisions = countOf(stats, "collision");
  const total = countOf(stats, "all");
  const counted = stats?.years_counted;
  return (
    <section className="detail" aria-label="Selected segment">
      <div className="detail-heading">
        <span className="road-badge">{road}</span>
        <span>
          <Route size={14} /> {decimal.format(length)} km
        </span>
      </div>
      <h2>{name}</h2>
      <p>Recorded events · {year === "all" ? coverageLabel(years) : year}</p>
      <div className="detail-stats">
        <div>
          <span>Crashes</span>
          <strong>{crashes === null ? "n/a" : format.format(crashes)}</strong>
        </div>
        <div>
          <span>Collisions</span>
          <strong>
            {collisions === null ? "n/a" : format.format(collisions)}
          </strong>
        </div>
        {kind === "all" && (
          <div>
            <span>All events</span>
            <strong>{total === null ? "n/a" : format.format(total)}</strong>
          </div>
        )}
      </div>
      {pending ? (
        <p role="status">Loading data…</p>
      ) : (
        <>
          {counted != null && counted > 0 && counted < years.length && (
            <p>
              Counted over {counted} of {years.length} years with a reliable
              count.
            </p>
          )}
          {(crashes === null || collisions === null) && (
            <p>n/a means no reliable count is available.</p>
          )}
        </>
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
