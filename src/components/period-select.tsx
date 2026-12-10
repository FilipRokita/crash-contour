import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { YearFilter } from "@/lib/use-statistics";

type Option = { value: YearFilter; label: string };

/** A listbox in the app's own style: native selects cannot be themed once open. */
export function PeriodSelect({
  years,
  value,
  onChange,
  labelledBy,
}: {
  years: number[];
  value: YearFilter;
  onChange: (value: YearFilter) => void;
  labelledBy: string;
}) {
  const options: Option[] = [
    { value: "all", label: "All years" },
    ...[...years].reverse().map((year) => ({
      value: year,
      label: String(year),
    })),
  ];
  // A year the data does not have (an old link) still shows what is filtered.
  if (value !== "all" && !years.includes(value))
    options.push({ value, label: String(value) });
  const selected = options.findIndex((option) => option.value === value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function show() {
    setActive(Math.max(0, selected));
    setOpen(true);
  }
  function choose(index: number) {
    onChange(options[index].value);
    setOpen(false);
  }
  function onKeyDown(event: React.KeyboardEvent) {
    const last = options.length - 1;
    const move = (next: number) => {
      event.preventDefault();
      if (open) setActive(Math.min(last, Math.max(0, next)));
      else show();
    };
    switch (event.key) {
      case "ArrowDown":
        return move(active + 1);
      case "ArrowUp":
        return move(active - 1);
      case "Home":
        return move(0);
      case "End":
        return move(last);
      case "Enter":
      case " ":
        event.preventDefault();
        return open ? choose(active) : show();
      case "Escape":
        if (open) {
          event.preventDefault();
          setOpen(false);
        }
        return;
      case "Tab":
        setOpen(false);
    }
  }

  return (
    <div className="period-select" ref={root}>
      <button
        type="button"
        role="combobox"
        className="period-trigger"
        aria-labelledby={labelledBy}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
      >
        <span>{options[Math.max(0, selected)].label}</span>
        <ChevronDown size={18} />
      </button>
      {open && (
        <ul className="period-list" role="listbox" id={id} aria-label="Period">
          {options.map((option, index) => (
            <li
              key={option.label}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === selected}
              data-active={index === active || undefined}
              // Keep focus on the trigger so the keyboard keeps working.
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
              onPointerMove={() => setActive(index)}
            >
              {option.label}
              {index === selected && <Check size={16} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
