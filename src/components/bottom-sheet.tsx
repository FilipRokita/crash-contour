import { useRef } from "react";
import { ChevronLeft, ChevronUp } from "lucide-react";

/**
 * Results panel. A card on the right on desktop, a bottom sheet on mobile (CSS decides).
 * The sheet has two heights: peek (totals only) and open. The handle drags or toggles.
 */
export function BottomSheet({
  open,
  onOpenChange,
  peek,
  action = "Ranking",
  back,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  peek: React.ReactNode;
  /** The peek button's label, "Ranking" until something is chosen. */
  action?: string;
  /** Steps one level up (segment to road to ranking) so it works while the sheet is collapsed. */
  back?: { label: string; onClick: () => void };
  children: React.ReactNode;
}) {
  const drag = useRef<{ y: number; moved: boolean } | null>(null);
  return (
    <aside
      className="panel glass"
      aria-label="Ranking and segment"
      data-snap={open ? "open" : "peek"}
    >
      <button
        type="button"
        className="sheet-handle"
        aria-expanded={open}
        aria-controls="panel-body"
        aria-label={open ? "Collapse results" : "Expand results"}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { y: event.clientY, moved: false };
        }}
        onPointerUp={(event) => {
          const start = drag.current;
          drag.current = null;
          if (!start) return;
          const delta = start.y - event.clientY;
          if (Math.abs(delta) > 30) {
            start.moved = true;
            onOpenChange(delta > 0);
          }
          // A drag already moved the sheet, so the click that follows must not toggle it back.
          if (start.moved) {
            event.currentTarget.dataset.dragged = "true";
          }
        }}
        onClick={(event) => {
          if (event.currentTarget.dataset.dragged) {
            delete event.currentTarget.dataset.dragged;
            return;
          }
          onOpenChange(!open);
        }}
      >
        <span aria-hidden="true" />
      </button>
      {!open && (
        <div className="sheet-peek">
          <div className={back ? "has-back" : undefined}>
            {back && (
              <button
                type="button"
                className="peek-back"
                aria-label={back.label}
                onClick={back.onClick}
              >
                <ChevronLeft size={18} aria-hidden />
              </button>
            )}
            {peek}
          </div>
          <button type="button" onClick={() => onOpenChange(true)}>
            {action} <ChevronUp size={18} />
          </button>
        </div>
      )}
      <div id="panel-body" className="panel-body">
        {children}
      </div>
    </aside>
  );
}
