import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Header } from "@/components/header";

export const metadata: Metadata = { title: "Methodology · Crash Contour" };
export const dynamic = "force-dynamic";

export default function Methodology() {
  const email = process.env.CONTACT_EMAIL ?? "";
  const contact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
  return (
    <>
      <Header methodology />
      <main className="methodology">
        <Link className="back-link" href="/">
          <ArrowLeft size={16} /> Back to the map
        </Link>
        <h1>Methodology</h1>
        <p className="method-intro">
          What the map measures, how events are assigned, and where the data has
          limits.
        </p>
        <section>
          <h2>Coverage</h2>
          <p>
            The map covers surveyed national road segments in Poland. The year
            selector shows the years included in the active dataset. The basemap
            also shows roads outside the study network.
          </p>
        </section>
        <section>
          <h2>Assigning events to roads</h2>
          <p>
            We match the reported road number and kilometre marker to the
            reference road network. Reported coordinates provide a cross-check
            where available. Outside the reference period, we require geographic
            corroboration. Conflicting or ambiguous records are counted in the
            import’s coverage report.
          </p>
        </section>
        <section>
          <h2>Reading the map</h2>
          <p>
            Crashes are recorded events with an injury or fatality. Collisions
            are recorded events without a recorded injury or fatality. Colors
            show counts assigned to each segment. Each event type uses fixed
            bands across years. Grey and n/a indicate that a reliable count is
            unavailable. Zero is shown only for a segment and year with verified
            coverage.
          </p>
          <p>
            The all years view adds up the years with a reliable count and
            leaves the others out, so a segment may be counted over fewer years
            than the dataset covers. Its color follows the yearly average, which
            keeps the same bands as a single year. The All events view adds
            crashes and collisions and uses its own bands, tuned to the spread
            of the data.
          </p>
        </section>
        <section>
          <h2>Traffic and comparisons</h2>
          <p>
            Average daily traffic is shown with its survey edition. Where
            coverage and the measurement year are confirmed, the exposure rate
            is the event count multiplied by 100 million and divided by average
            daily traffic, days in the selected year and segment length in
            kilometres.
          </p>
          <p>
            Counts reflect available recorded events and the quality of location
            data. They describe historical results. A comparison is meaningful
            only across compatible periods, road types and traffic measurements.
          </p>
        </section>
        <section>
          <h2>Sources</h2>
          <p>
            Road segments and traffic measurements come from the General
            Directorate for National Roads and Motorways (GDDKiA), General
            Traffic Census 2020/21.
          </p>
          <a href="https://www.gov.pl/web/gddkia/generalny-pomiar-ruchu-20202021">
            GDDKiA survey data <ArrowUpRight size={15} />
          </a>
        </section>
        {contact && (
          <p className="library-notices">
            Questions or corrections:{" "}
            <a href={"mailto:" + contact}>{contact}</a>
          </p>
        )}
        <p className="library-notices">
          <a href="/third-party-notices.txt">Third-party software notices</a>
        </p>
      </main>
    </>
  );
}
