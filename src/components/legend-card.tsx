import type { Manifest, View } from "@/lib/api";

const NOUN: Record<View, string> = {
  all: "Events",
  crash: "Crashes",
  collision: "Collisions",
};

export function LegendCard({
  bands,
  kind,
}: {
  bands: Manifest["legends"][string];
  kind: View;
}) {
  if (!bands.length) return null;
  return (
    <section className="legend glass" aria-label="Legend">
      <strong>{NOUN[kind]} per year on a segment</strong>
      <div className="legend-bands">
        {bands.map((band) => (
          <span key={band.label}>
            <i style={{ background: band.color }} />
            {band.label}
          </span>
        ))}
        <span>
          <i className="legend-missing" />
          n/a
        </span>
      </div>
    </section>
  );
}
