import { ChevronDown, Search, X } from "lucide-react";
import { coverageLabel, format } from "@/lib/format";
import type { Manifest, View } from "@/lib/api";
import type { Filters } from "@/lib/use-filters";

const KINDS: { value: View; label: string }[] = [
  { value: "all", label: "All" },
  { value: "crash", label: "Crashes" },
  { value: "collision", label: "Collisions" },
];

export function FilterCard({
  data,
  filters,
  onChange,
  onSearch,
  total,
  segmentCount,
}: {
  data: Manifest;
  filters: Filters;
  onChange: (next: Partial<Filters>) => void;
  onSearch: (text: string) => void;
  /** What the totals line describes, for example "events, 2018–2024". */
  total: { value: number; caption: string };
  /** Shown only while no road is chosen. */
  segmentCount: number | null;
}) {
  const { year, kind, road } = filters;
  return (
    <section className="filter-card glass" aria-label="Filters">
      <label className="road-search">
        <Search size={16} />
        <input
          aria-label="Search by road number"
          placeholder="Find a road, e.g. A4"
          value={road}
          onChange={(event) => onSearch(event.target.value)}
        />
        {road && (
          <button
            type="button"
            aria-label="Clear road search"
            onClick={() => onSearch("")}
          >
            <X size={15} />
          </button>
        )}
      </label>
      <div className="field period-field">
        <label htmlFor="period">
          Period <span>{coverageLabel(data.years)}</span>
        </label>
        <div className="select-field">
          <select
            id="period"
            value={year}
            onChange={(event) =>
              onChange({
                year:
                  event.target.value === "all"
                    ? "all"
                    : Number(event.target.value),
              })
            }
          >
            <option value="all">All years</option>
            {[...data.years].reverse().map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <ChevronDown size={18} />
        </div>
      </div>
      <div className="field kind-field">
        <span className="field-label" id="events-label">
          Events
        </span>
        <div
          className="event-toggle"
          role="group"
          aria-labelledby="events-label"
        >
          {KINDS.map(({ value, label }) => (
            <button
              key={value}
              aria-pressed={kind === value}
              onClick={() => onChange({ kind: value })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="totals">
        <div>
          <strong>{format.format(total.value)}</strong>
          <span>{total.caption}</span>
        </div>
        {segmentCount !== null && (
          <div className="totals-side">
            <strong>{format.format(segmentCount)}</strong>
            <span>segments</span>
          </div>
        )}
      </div>
      {data.demo && <span className="demo-label">Demo data</span>}
    </section>
  );
}
