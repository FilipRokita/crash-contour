import { ArrowUpRight, Map as MapIcon, BookOpen } from "lucide-react";
import Link from "next/link";

export function Header({
  email,
  methodology = false,
}: {
  email?: string;
  methodology?: boolean;
}) {
  return (
    <header className="topbar">
      <Link href="/" className="brand" aria-label="Crash Contour home">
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
        <span>
          Crash<span className="brand-accent"> Contour</span>
        </span>
      </Link>
      <nav aria-label="Main navigation" className="nav-links">
        <Link href="/" aria-current={methodology ? undefined : "page"}>
          <MapIcon size={15} /> <span>Explore</span>
        </Link>
        <Link
          href="/methodology"
          aria-current={methodology ? "page" : undefined}
        >
          <BookOpen size={15} /> <span>Methodology</span>
        </Link>
      </nav>
      {email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && (
        <a href={"mailto:" + email} className="contact" aria-label="Contact">
          <span>Contact</span> <ArrowUpRight size={14} />
        </a>
      )}
    </header>
  );
}
