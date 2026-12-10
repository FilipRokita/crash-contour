import { useId, useState } from "react";
import { Search, X } from "lucide-react";
import { suggest } from "@/lib/roads";
import { PeriodSelect } from "./period-select";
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
  roads,
  segments,
  onPickRoad,
  onPickSegment,
  onClear,
  total,
  segmentCount,
  segmentName,
}: {
  data: Manifest;
  filters: Filters;
  onChange: (next: Partial<Filters>) => void;
  roads: readonly string[];
  segments: readonly { id: string; name: string; road: string }[];
  onPickRoad: (road: string) => void;
  onPickSegment: (id: string) => void;
  onClear: () => void;
  /** What the totals line describes, for example "events, 2018–2024". */
  total: { value: number; caption: string };
  /** Shown only while no road is chosen. */
  segmentCount: number | null;
  /** The chosen segment. The search shows it instead of the road, so it mirrors the selection. */
  segmentName?: string;
}) {
  const { year, kind, road } = filters;
  return (
    <section className="filter-card glass" aria-label="Filters">
      <RoadSearch
        value={segmentName ?? road}
        selected={Boolean(segmentName)}
        roads={roads}
        segments={segments}
        onPickRoad={onPickRoad}
        onPickSegment={onPickSegment}
        onClear={onClear}
      />
      <div className="field period-field">
        <span className="field-label" id="period-label">
          Period <span>{coverageLabel(data.years)}</span>
        </span>
        <PeriodSelect
          years={data.years}
          value={year}
          onChange={(value) => onChange({ year: value })}
          labelledBy="period-label"
        />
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

type Choice = { key: string; label: string; road: string; run: () => void };

/** Typing only suggests. The map and the ranking change when something is picked. */
function RoadSearch({
  value,
  selected,
  roads,
  segments,
  onPickRoad,
  onPickSegment,
  onClear,
}: {
  value: string;
  selected: boolean;
  roads: readonly string[];
  segments: readonly { id: string; name: string; road: string }[];
  onPickRoad: (road: string) => void;
  onPickSegment: (id: string) => void;
  onClear: () => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const found = draft ? suggest(draft, roads, segments) : null;
  const choices: Choice[] = found
    ? [
        ...found.roads.map((road) => ({
          key: `road-${road}`,
          label: road,
          road: "",
          run: () => onPickRoad(road),
        })),
        ...found.segments.map((item) => ({
          key: item.id,
          label: item.name,
          road: item.road,
          run: () => onPickSegment(item.id),
        })),
      ]
    : [];
  const shown = Boolean(draft);
  const pick = (choice: Choice) => {
    setDraft(null);
    choice.run();
  };
  const optionId = (index: number) => `${id}-${index}`;
  return (
    <div className="road-search-wrap">
      <div className="road-search">
        <Search size={16} aria-hidden />
        <input
          role="combobox"
          aria-label="Search by road number"
          aria-expanded={shown}
          aria-controls={shown ? `${id}-list` : undefined}
          aria-activedescendant={choices.length ? optionId(active) : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder="Find a road or segment"
          value={draft ?? value}
          onFocus={(event) => selected && event.target.select()}
          onBlur={() => setDraft(null)}
          onChange={(event) => {
            setDraft(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setDraft(null);
            else if (event.key === "ArrowDown" && choices.length) {
              event.preventDefault();
              setActive((active + 1) % choices.length);
            } else if (event.key === "ArrowUp" && choices.length) {
              event.preventDefault();
              setActive((active - 1 + choices.length) % choices.length);
            } else if (event.key === "Enter" && choices[active])
              pick(choices[active]);
          }}
        />
        {(draft ?? value) && (
          <button
            type="button"
            aria-label="Clear road search"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setDraft(null);
              onClear();
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>
      {shown && (
        <div
          className="search-results"
          // Keep focus in the input so a click is not lost to the blur.
          onMouseDown={(event) => event.preventDefault()}
        >
          {choices.length ? (
            <ul id={`${id}-list`} role="listbox" aria-label="Search results">
              {choices.map((choice, index) => (
                <li
                  key={choice.key}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === active}
                  data-active={index === active || undefined}
                  onClick={() => pick(choice)}
                >
                  {choice.road ? (
                    <>
                      <span>{choice.label}</span>
                      <b className="road-badge">{choice.road}</b>
                    </>
                  ) : (
                    <>
                      <b className="road-badge">{choice.label}</b>
                      <span>Whole road</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p id={`${id}-list`} className="search-empty">
              {`Nothing matches "${draft}".`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
