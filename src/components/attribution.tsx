"use client";

import { useState } from "react";
import { Info } from "lucide-react";

/** Credit for the default basemap, collapsed to an icon until hovered or tapped. A custom NEXT_PUBLIC_MAP_STYLE brings its own control instead. */
export function Attribution() {
  const [open, setOpen] = useState(false);
  return (
    <p className="attribution" data-open={open || undefined}>
      <button
        type="button"
        className="attribution-toggle"
        aria-expanded={open}
        aria-label="Map credits"
        onClick={() => setOpen(!open)}
      >
        <Info size={15} aria-hidden />
      </button>
      <span className="attribution-text">
        ©{" "}
        <a
          href="https://openfreemap.org"
          target="_blank"
          rel="noopener noreferrer"
        >
          OpenFreeMap
        </a>{" "}
        ©{" "}
        <a
          href="https://www.maptiler.com/copyright/"
          target="_blank"
          rel="noopener noreferrer"
        >
          OpenMapTiles
        </a>{" "}
        Data from{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
        >
          OpenStreetMap
        </a>
      </span>
    </p>
  );
}
