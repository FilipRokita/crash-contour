import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { Header } from "@/components/header";

export const metadata: Metadata = { title: "Methodology · Crash Contour" };
export const dynamic = "force-dynamic";

export default function Methodology() {
  const email = process.env.CONTACT_EMAIL ?? "";
  const contact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
  return (
    <div className="page">
      <Header methodology />
      <div className="page-scroll">
        <main className="methodology">
          <h1>Methodology</h1>
          <p className="method-intro">
            What the map measures, how events are assigned, and where the data
            has limits.
          </p>
          <section className="glass">
            <h2>Coverage</h2>
            <p>
              The map covers surveyed national road segments in Poland. The
              period selector shows the years included in the active dataset.
              The basemap also shows roads outside the study network.
            </p>
          </section>
          <section className="glass">
            <h2>Assigning events to roads</h2>
            <p>
              We match the reported road number and kilometre marker to the
              reference road network. Reported coordinates provide a cross-check
              where available. Outside the reference period, we require
              geographic corroboration. Conflicting or ambiguous records are
              counted in the import’s coverage report.
            </p>
          </section>
          <section className="glass">
            <h2>Reading the map</h2>
            <p>
              Crashes are recorded events with an injury or fatality. Collisions
              are recorded events without a recorded injury or fatality. Colors
              show counts assigned to each segment. Each event type uses fixed
              bands across years. A thin dashed line and n/a mean that a
              reliable count is unavailable. That is not the same as zero. A
              solid slate line means zero, shown only for a segment and year
              with verified coverage.
            </p>
            <p>
              The all years view adds up the years with a reliable count and
              leaves the others out, so a segment may be counted over fewer
              years than the dataset covers. Its color follows the yearly
              average, which keeps the same bands as a single year. The All
              events view adds crashes and collisions and uses its own bands,
              tuned to the spread of the data.
            </p>
          </section>
          <section className="glass">
            <h2>Ranking</h2>
            <p>
              The ranking lists roads by their recorded events in the chosen
              period and event type. Total adds up the events on the road, so
              long roads rank high. Per km divides the yearly events by the
              length of the segments with a reliable count, which makes roads of
              different length comparable. Segments without a reliable count are
              left out of every sum, and segments under 2 km are not ranked per
              km because a few events would swing the rate. Open a road to rank
              its segments the same way.
            </p>
            <p>
              Segment names come from the source. W. stands for junction
              (węzeł), for example W. Rudno.
            </p>
          </section>
          <section className="glass">
            <h2>Traffic and comparisons</h2>
            <p>
              Average daily traffic is shown with its survey edition. Where
              coverage and the measurement year are confirmed, the exposure rate
              is the event count multiplied by 100 million and divided by
              average daily traffic, days in the selected year and segment
              length in kilometres.
            </p>
            <p>
              Counts reflect available recorded events and the quality of
              location data. They describe historical results. A comparison is
              meaningful only across compatible periods, road types and traffic
              measurements.
            </p>
          </section>
          <section className="glass">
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
      </div>
    </div>
  );
}
