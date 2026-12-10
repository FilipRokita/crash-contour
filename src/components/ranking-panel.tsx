import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { decimal, format } from "@/lib/format";
import {
  MIN_PER_KM_LENGTH,
  type Metric,
  type RoadRow,
  type SegmentRow,
} from "@/lib/ranking";

const VISIBLE = 6;

export function BackButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button className="back-button" type="button" onClick={onClick}>
      <ChevronLeft size={16} /> {label}
    </button>
  );
}

function MetricToggle({
  metric,
  onChange,
}: {
  metric: Metric;
  onChange: (metric: Metric) => void;
}) {
  return (
    <div className="metric-toggle" role="group" aria-label="Rank by">
      {(
        [
          ["total", "Total"],
          ["perKm", "Per km"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          aria-pressed={metric === value}
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Bar({ share }: { share: number }) {
  return (
    <span className="rank-bar" aria-hidden="true">
      <span style={{ width: Math.max(4, share) + "%" }} />
    </span>
  );
}

function Notice({
  children,
  action,
  onAction,
}: {
  children: React.ReactNode;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="empty" role="status">
      <p>{children}</p>
      {action && <button onClick={onAction}>{action}</button>}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="rank-list" aria-busy="true">
      {Array.from({ length: VISIBLE }, (_, index) => (
        <div className="rank-row skeleton" key={index}>
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

type State = { pending: boolean; failed: boolean; onRetry: () => void };

export function RoadRanking({
  rows,
  metric,
  onMetric,
  subtitle,
  query,
  onOpen,
  onClear,
  state,
}: {
  rows: RoadRow[];
  metric: Metric;
  onMetric: (metric: Metric) => void;
  subtitle: string;
  /** The search text when it matches more than one road, else empty. */
  query: string;
  onOpen: (road: string) => void;
  onClear: () => void;
  state: State;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, VISIBLE);
  const value = (row: RoadRow) =>
    metric === "total" ? row.total : (row.perKm ?? 0);
  const top = Math.max(1, ...rows.map(value));
  return (
    <>
      <div className="panel-heading">
        <div>
          <h2>{query ? `Roads matching "${query}"` : "Road ranking"}</h2>
          <span>
            {metric === "total" ? subtitle : `${subtitle}, per km a year`}
          </span>
        </div>
        <MetricToggle metric={metric} onChange={onMetric} />
      </div>
      {state.failed ? (
        <Notice action="Try again" onAction={state.onRetry}>
          Could not load this data.
        </Notice>
      ) : state.pending ? (
        <Skeleton />
      ) : !rows.length ? (
        <Notice action={query ? "Clear search" : undefined} onAction={onClear}>
          {query ? `No road matches "${query}".` : "No roads to rank."}
        </Notice>
      ) : (
        <>
          <div
            className="rank-list"
            role="region"
            tabIndex={0}
            aria-label="Roads"
          >
            {shown.map((row, index) => (
              <button
                className="rank-row"
                key={row.road}
                onClick={() => onOpen(row.road)}
              >
                <span className="rank-number">{index + 1}</span>
                <span className="road-badge">{row.road}</span>
                <span className="rank-name">
                  {decimal.format(row.km)} km surveyed
                </span>
                <span className="rank-value">
                  {metric === "total" ? (
                    format.format(row.total)
                  ) : (
                    <>
                      {decimal.format(row.perKm ?? 0)}
                      <small>per km</small>
                    </>
                  )}
                </span>
                <Bar share={(value(row) / top) * 100} />
              </button>
            ))}
          </div>
          {rows.length > VISIBLE && (
            <button className="show-more" onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `Show all ${rows.length} roads`}
            </button>
          )}
        </>
      )}
    </>
  );
}

export function RoadSegments({
  road,
  km,
  events,
  rows,
  hidden,
  metric,
  onMetric,
  onBack,
  onOpen,
  state,
}: {
  road: string;
  km: number;
  events: number;
  rows: SegmentRow[];
  /** Segments left out of the per km ranking because they are too short. */
  hidden: number;
  metric: Metric;
  onMetric: (metric: Metric) => void;
  onBack: () => void;
  onOpen: (id: string) => void;
  state: State;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, VISIBLE);
  const value = (row: SegmentRow) =>
    metric === "total" ? (row.count ?? 0) : (row.perKm ?? 0);
  const top = Math.max(1, ...rows.map(value));
  return (
    <>
      <div className="panel-nav">
        <BackButton label="Ranking" onClick={onBack} />
        <MetricToggle metric={metric} onChange={onMetric} />
      </div>
      <div className="road-header">
        <span className="road-badge">{road}</span>
        <span>
          {decimal.format(km)} km surveyed · <b>{format.format(events)}</b>{" "}
          events
        </span>
      </div>
      {state.failed ? (
        <Notice action="Try again" onAction={state.onRetry}>
          Could not load this data.
        </Notice>
      ) : state.pending ? (
        <Skeleton />
      ) : (
        <>
          <div
            className="rank-list"
            role="region"
            tabIndex={0}
            aria-label="Road segments"
          >
            {shown.map((row, index) => (
              <button
                className="rank-row"
                key={row.id}
                onClick={() => onOpen(row.id)}
              >
                <span className="rank-number">{index + 1}</span>
                <span className="rank-name wrap">{row.name}</span>
                <span className="rank-value">
                  {metric === "total"
                    ? row.count === null
                      ? "n/a"
                      : format.format(row.count)
                    : `${decimal.format(row.perKm ?? 0)}/km`}
                  <small>{decimal.format(row.lengthKm)} km</small>
                </span>
                <Bar
                  share={row.count === null ? 0 : (value(row) / top) * 100}
                />
              </button>
            ))}
          </div>
          {rows.length > VISIBLE && (
            <button className="show-more" onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `Show all ${rows.length} segments`}
            </button>
          )}
          {metric === "perKm" && hidden > 0 && (
            <p className="footnote">
              Segments under {MIN_PER_KM_LENGTH} km are not ranked per km.
            </p>
          )}
        </>
      )}
    </>
  );
}
