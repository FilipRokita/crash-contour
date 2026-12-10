"use client";

import { ArrowUpRight, Map as MapIcon, BookOpen } from "lucide-react";
import Link from "next/link";
import { AUTHOR_NAME, AUTHOR_URL } from "@/lib/site";

export function Header({
  methodology = false,
  onHome,
}: {
  methodology?: boolean;
  /** Resets the explorer instead of navigating, so the logo always means a clean start. */
  onHome?: () => void;
}) {
  return (
    <header className="topbar">
      <Link
        href="/"
        className="brand glass"
        aria-label="Crash Contour home"
        onClick={(event) => {
          // Let a new-tab click (Ctrl, Cmd, Shift, middle button) navigate as usual.
          if (
            !onHome ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.button !== 0
          )
            return;
          event.preventDefault();
          onHome();
        }}
      >
        <span className="brand-mark">
          <svg width="28" height="28" viewBox="0 0 48 48" aria-hidden="true">
            <g transform="translate(1.8 0)" fill="none">
              <path
                d="M35.87 14.04A15.5 15.5 0 1 0 35.87 33.96"
                stroke="#04201d"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d="M34.34 12.46A15.5 15.5 0 1 0 34.34 35.54"
                stroke="#3dd6c6"
                strokeWidth="1.8"
                strokeDasharray="2.70 4.16"
              />
            </g>
          </svg>
        </span>
        <span className="brand-name">
          Crash<span className="brand-accent"> Contour</span>
        </span>
      </Link>
      <nav aria-label="Main navigation" className="nav-links glass">
        <Link href="/" aria-current={methodology ? undefined : "page"}>
          <MapIcon size={16} /> <span>Explore</span>
        </Link>
        <Link
          href="/methodology"
          aria-current={methodology ? "page" : undefined}
        >
          <BookOpen size={16} /> <span>Methodology</span>
        </Link>
      </nav>
      <a
        href={AUTHOR_URL}
        className="author glass"
        target="_blank"
        rel="noopener noreferrer"
      >
        Built by <b>{AUTHOR_NAME}</b> <ArrowUpRight size={14} />
      </a>
    </header>
  );
}
