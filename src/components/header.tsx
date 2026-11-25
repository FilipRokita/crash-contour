import { ArrowUpRight, Layers3, Map as MapIcon, BookOpen } from "lucide-react";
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
          <Layers3 size={20} strokeWidth={2.1} />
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
