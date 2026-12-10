"""Fictional dataset for trying the app without official data."""

import hashlib

from ..application.ports import Snapshot
from ..domain.models import AnnualStats, Segment
from ..infrastructure.files import GPR_EDITION


def demo_snapshot() -> Snapshot:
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
