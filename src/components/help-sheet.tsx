import { useEffect, useRef } from "react";
import Link from "next/link";
import { CircleHelp, X } from "lucide-react";
import type { Manifest, View } from "@/lib/api";
import { ATTRIBUTION, AUTHOR_NAME, AUTHOR_URL } from "@/lib/site";
import { LegendCard } from "./legend-card";

export function HelpButton({
  onClick,
  ref,
}: {
  onClick: () => void;
  ref: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
      type="button"
      className="help-button glass"
      aria-label="About the map"
      onClick={onClick}
    >
      <CircleHelp size={20} />
    </button>
  );
}

/** Mobile only: how to read the map, the legend, credits. Desktop has the legend card instead. */
export function HelpSheet({
  bands,
  kind,
  customStyle,
  onClose,
}: {
  bands: Manifest["legends"][string];
  kind: View;
  /** A custom basemap style brings its own attribution control, so the fixed text is left out. */
  customStyle: boolean;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  // Focus the sheet once when it opens, and keep Tab inside it while it is open.
  useEffect(() => {
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
      if (event.key !== "Tab" || !sheet.current) return;
      const items =
        sheet.current.querySelectorAll<HTMLElement>("a[href], button");
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <section
      ref={sheet}
      className="help-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-title"
    >
      <div className="help-heading">
        <h2 id="help-title">Reading the map</h2>
        <button ref={close} type="button" aria-label="Close" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <div>
        <h3>Colour</h3>
        <p>
          Average events a year on each road segment. Yellow is few, red is
          many.
        </p>
        <LegendCard bands={bands} kind={kind} inline />
      </div>
      <div>
        <h3>Dashed line</h3>
        <p>No reliable count for that segment. This is not the same as zero.</p>
      </div>
      <div>
        <h3>Crashes and collisions</h3>
        <p>
          Crashes involve injured or killed people. Collisions are damage only.
        </p>
      </div>
      <div>
        <h3>Segment names</h3>
        <p>W. stands for junction (węzeł), for example W. Rudno.</p>
      </div>
      <Link className="help-link" href="/methodology">
        Full methodology
      </Link>
      <p className="help-credits">
        {!customStyle && <>Map {ATTRIBUTION}.</>}
        <br />
        Built by{" "}
        <a href={AUTHOR_URL} target="_blank" rel="noopener noreferrer">
          {AUTHOR_NAME}
        </a>
      </p>
    </section>
  );
}
