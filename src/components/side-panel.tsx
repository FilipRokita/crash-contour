import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  countOf,
  type AnnualResult,
  type RoadSegment,
  type View,
} from "@/lib/api";
import { format } from "@/lib/format";

/** Temporary segment list. The road ranking replaces it. */
export function SegmentList({
  segments,
  statistics,
  kind,
  selection,
  error,
  onRetry,
  onSelect,
  limit,
  onMore,
}: {
  segments: RoadSegment[];
  statistics: Map<string, AnnualResult>;
  kind: View;
  selection: string;
  error: boolean;
  onRetry: () => void;
  onSelect: (id: string) => void;
  limit: number;
  onMore: () => void;
}) {
  return (
    <>
      <div className="panel-heading">
        <h2>Road segments</h2>
        <span>{format.format(segments.length)}</span>
      </div>
      <div
        className="segment-list"
        role="region"
        tabIndex={0}
        aria-label="Road segments"
      >
        {error && (
          <div className="empty">
            <p>Could not load this data.</p>
            <button onClick={onRetry}>Try again</button>
          </div>
        )}
        {!segments.length && (
          <div className="empty">No roads match this search.</div>
        )}
        {segments.slice(0, limit).map((item) => {
          const value = countOf(statistics.get(item.id), kind);
          return (
            <button
              className="segment"
              key={item.id}
              aria-pressed={selection === item.id}
              onClick={() => onSelect(item.id)}
            >
              <span className="road-badge">{item.properties.road}</span>
              <span className="segment-name">{item.properties.name}</span>
              <span className="segment-value">
                {value === null ? "n/a" : format.format(value)}
              </span>
              <ChevronRight size={13} />
            </button>
          );
        })}
        {segments.length > limit && (
          <button className="show-more" onClick={onMore}>
            Show more segments
          </button>
        )}
      </div>
    </>
  );
}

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
