import argparse
import hashlib
import json
from dataclasses import asdict
from pathlib import Path

from ..application.ingest import aggregate
from ..application.ports import Snapshot
from ..domain.matching import Matcher
from ..domain.models import AnnualStats, Segment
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


def _demo() -> Snapshot:
    routes = (
        (
            "A1",
            "Gdańsk to Toruń",
            "22",
            [(18.62, 54.28), (18.68, 54.11), (18.73, 53.77), (18.63, 53.40), (18.60, 53.03)],
        ),
        (
            "S7",
            "Warsaw to Radom",
            "14",
            [(21.02, 52.17), (20.97, 52.01), (20.91, 51.80), (21.04, 51.59), (21.11, 51.42)],
        ),
        (
            "A2",
            "Poznań to Łódź",
            "30",
            [(16.90, 52.33), (17.40, 52.29), (18.22, 52.20), (19.03, 52.12), (19.45, 51.90)],
        ),
        (
            "A4",
            "Wrocław to Katowice",
            "02",
            [(16.93, 51.05), (17.33, 50.81), (17.85, 50.60), (18.40, 50.37), (19.01, 50.27)],
        ),
        (
            "S8",
            "Wrocław to Łódź",
            "10",
            [(17.15, 51.15), (17.66, 51.34), (18.18, 51.40), (18.70, 51.55), (19.36, 51.66)],
        ),
        (
            "S3",
            "Szczecin to Gorzów",
            "32",
            [(14.62, 53.40), (14.77, 53.16), (15.01, 52.96), (15.18, 52.72)],
        ),
        (
            "S19",
            "Lublin to Rzeszów",
            "06",
            [(22.58, 51.24), (22.49, 50.93), (22.19, 50.48), (22.03, 50.11)],
        ),
        ("7", "Kraków to Rabka", "12", [(19.94, 50.02), (19.91, 49.84), (19.90, 49.60)]),
    )
    segments = []
    stats = []
    years = (2020, 2021, 2022, 2023, 2024)
    for road_index, (road, name, region, points) in enumerate(routes):
        for index, (start, end) in enumerate(zip(points, points[1:], strict=False)):
            identifier = f"{road.lower()}-{index + 1}"
            segments.append(
                Segment(
                    identifier,
                    road,
                    f"{name} · section {index + 1}",
                    18 + 5 * index,
                    index * 20_000,
                    (index + 1) * 20_000,
                    region,
                    {"type": "LineString", "coordinates": [start, end]},
                    9_000 + 1_800 * (index + road_index),
                    2021,
                )
            )
            for year in years:
                if (index + road_index + year) % 17 == 0:
                    continue
                crash = (year + 3 * index + 7 * road_index) % 15
                stats.append(
                    AnnualStats(
                        identifier,
                        year,
                        crash,
                        crash * 6 + index,
                        True,
                    )
                )
    return Snapshot(
        hashlib.sha256(b"crash-contour-demo-v1").hexdigest(),
        years,
        GPR_EDITION,
        True,
        tuple(segments),
        tuple(stats),
    )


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
            print("Demo activated" if _repository().publish(_demo()) else "Demo already present")
        case "rollback":
            if not _repository().rollback():
                raise SystemExit("No previous dataset is available")
            print("Previous dataset activated")
        case "prune":
            print(f"Removed {_repository().prune()} archived datasets")


if __name__ == "__main__":
    main()
