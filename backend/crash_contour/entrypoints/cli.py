import argparse
import json
from dataclasses import asdict
from pathlib import Path

from ..application.ingest import aggregate
from ..application.ports import Snapshot
from ..domain.matching import Matcher
from ..infrastructure.files import (
    GPR_EDITION,
    certify,
    distance_to,
    events_from,
    fingerprint,
    network_from,
    sort_events,
)
from ..infrastructure.postgres import PostgresDatasets, engine_for
from .demo import demo_snapshot
from .settings import Settings

IMPORT_VERSION = "import-v2"


def _identity(
    paths: list[Path | None], years: tuple[int, ...], gps_fallback_m: int | None, matcher: Matcher
) -> str:
    """Identify a snapshot by its inputs and by every setting that changes the result."""
    reference = sorted(matcher.reference_years)
    return fingerprint(paths, f"{IMPORT_VERSION}:{years}:{gps_fallback_m}:{reference}")


def _repository() -> PostgresDatasets:
    url = Settings().database_write_url
    if not url:
        raise SystemExit("DATABASE_WRITE_URL is required")
    return PostgresDatasets(engine_for(url))


def _years(value: str) -> tuple[int, ...]:
    try:
        years = tuple(sorted({int(year) for year in value.split(",")}))
    except ValueError as error:
        raise argparse.ArgumentTypeError("Use comma-separated years, e.g. 2020,2021") from error
    if any(not 1900 <= year <= 2100 for year in years):
        raise argparse.ArgumentTypeError("Year must be between 1900 and 2100")
    return years


def _import(args: argparse.Namespace) -> None:
    segments, shapes = network_from(args.roads, args.traffic, args.errata)
    certified = certify(args.certified)
    allowed = {(segment.id, year) for segment in segments for year in args.years}
    if not certified <= allowed:
        raise SystemExit("Coverage file references an unknown segment or unselected year")
    matcher = Matcher(segments, distance_to(shapes), gps_fallback_m=args.gps_fallback_m)
    with sort_events(events_from(args.events)) as sorted_events:
        statistics, coverage = aggregate(sorted_events, matcher.match, args.years, certified)
    report = {
        **asdict(coverage),
        "assigned_share": coverage.assigned_share,
        "eligible_share": coverage.eligible_share,
        "network_segments": len(segments),
        "network_segments_with_statistics": len({item.segment_id for item in statistics}),
        "eligible_definition": "Assigned or ambiguous on the reference network",
        "segments_with_traffic": sum(s.aadt is not None for s in segments),
        "verified_segment_years": len(certified),
        "years_with_assignments": sorted(
            {item.year for item in statistics if item.crashes or item.collisions}
        ),
    }
    if args.report:
        args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: value for key, value in report.items() if key != "by_year_region_kind"}))
    if not coverage.assigned or not set(args.years) <= set(report["years_with_assignments"]):
        raise SystemExit("Each selected year requires at least one matched record")
    if args.dry_run:
        return
    identity = _identity(
        [args.events, args.roads, args.traffic, args.errata, args.certified],
        args.years,
        args.gps_fallback_m,
        matcher,
    )
    snapshot = Snapshot(identity, args.years, GPR_EDITION, False, segments, statistics)
    print("Dataset activated" if _repository().publish(snapshot) else "Dataset already imported")


def main() -> None:
    parser = argparse.ArgumentParser(description="Import and maintain Crash Contour datasets")
    commands = parser.add_subparsers(dest="command", required=True)
    for command in ("seed", "rollback", "prune"):
        commands.add_parser(command)
    importer = commands.add_parser("import")
    for field in ("events", "roads", "traffic"):
        importer.add_argument(f"--{field}", type=Path, required=True)
    for field in ("errata", "certified", "report"):
        importer.add_argument(f"--{field}", type=Path)
    importer.add_argument("--years", type=_years, required=True)
    importer.add_argument("--gps-fallback-m", type=int, choices=(20, 30, 50))
    importer.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    match args.command:
        case "import":
            _import(args)
        case "seed":
            print(
                "Demo activated"
                if _repository().publish(demo_snapshot())
                else "Demo already present"
            )
        case "rollback":
            if not _repository().rollback():
                raise SystemExit("No previous dataset is available")
            print("Previous dataset activated")
        case "prune":
            print(f"Removed {_repository().prune()} archived datasets")


if __name__ == "__main__":
    main()
