from calendar import isleap
from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum
from math import ceil


class EventKind(StrEnum):
    CRASH = "crash"
    COLLISION = "collision"


class MatchStatus(StrEnum):
    ASSIGNED = "assigned"
    OUTSIDE_NETWORK = "outside_network"
    AMBIGUOUS = "ambiguous"
    MISSING_LOCATION = "missing_location"
    INVALID = "invalid"


@dataclass(frozen=True, slots=True)
class Segment:
    id: str
    road: str
    name: str
    length_km: float
    start_m: int | None
    end_m: int | None
    region: str
    geometry: dict
    aadt: int | None = None
    measurement_year: int | None = None


@dataclass(frozen=True, slots=True)
class Event:
    id: str
    year: int | None
    region: str
    kind: EventKind | None
    road: str | None
    kilometre_m: int | None
    point: tuple[float, float] | None = None


@dataclass(frozen=True, slots=True)
class Match:
    status: MatchStatus
    segment_id: str | None = None
    method: str | None = None


@dataclass(frozen=True, slots=True)
class AnnualStats:
    segment_id: str
    year: int
    crashes: int
    collisions: int
    verified: bool = False

    @property
    def reliable(self) -> bool:
        return self.verified or self.crashes + self.collisions > 0

    def rates(
        self, *, length_km: float, aadt: int | None, measurement_year: int | None
    ) -> tuple[float | None, float | None]:
        if not self.verified or measurement_year != self.year or not aadt or length_km <= 0:
            return None, None
        days = 366 if isleap(self.year) else 365
        exposure = days * length_km * aadt
        return self.crashes * 100_000_000 / exposure, self.collisions * 100_000_000 / exposure


@dataclass(frozen=True, slots=True)
class PeriodStats:
    """Totals over the reliable years of one segment."""

    segment_id: str
    years_counted: int
    crashes: int
    collisions: int
    verified: bool

    @property
    def total(self) -> int:
        return self.crashes + self.collisions


def combine(stats: Iterable[AnnualStats]) -> list[PeriodStats]:
    """Sum each segment over its reliable years; unreliable years are left out."""
    result: dict[str, PeriodStats] = {}
    for item in stats:
        current = result.get(item.segment_id) or PeriodStats(item.segment_id, 0, 0, 0, False)
        counted = item.reliable
        result[item.segment_id] = PeriodStats(
            item.segment_id,
            current.years_counted + counted,
            current.crashes + (item.crashes if counted else 0),
            current.collisions + (item.collisions if counted else 0),
            current.verified or item.verified,
        )
    return list(result.values())


ALL = "all"

ZERO_COLOR = "#5a6a88"
NO_COUNT_COLOR = "#a9b8cf"
# Pale yellow to dark crimson. Checked under protan, deutan and tritan simulation: neighbouring
# bands, zero and no-count stay at least dE 17 apart.
RAMP = ["#fdf0a8", "#fbc547", "#ee7a22", "#d6423a", "#96174f"]


def _bands(*bands: tuple[int | None, str]) -> list[tuple[int | None, str, str]]:
    """A zero band plus five ramp bands; each entry is the band's upper bound and label."""
    return [(0, "0", ZERO_COLOR)] + [
        (upper, label, color) for (upper, label), color in zip(bands, RAMP, strict=True)
    ]


# Fixed thresholds keep the same color meaningful across years. They follow the spread of the
# yearly average per segment over the 1,706 segments with a reliable count (2018-2024):
# events about p25 5, p50 11, p75 20, p90 33; crashes mostly 1 to 3; collisions close to events.
BANDS: dict[str, list[tuple[int | None, str, str]]] = {
    EventKind.CRASH: _bands((1, "1"), (2, "2"), (3, "3"), (5, "4–5"), (None, "6+")),
    EventKind.COLLISION: _bands(
        (5, "1–5"), (10, "6–10"), (20, "11–20"), (35, "21–35"), (None, "36+")
    ),
    ALL: _bands((5, "1–5"), (11, "6–11"), (20, "12–20"), (40, "21–40"), (None, "41+")),
}


def band_color(kind: str, count: int | None) -> str:
    if count is None:
        return NO_COUNT_COLOR
    return next(color for upper, _, color in BANDS[kind] if upper is None or count <= upper)


def average_color(kind: str, total: int, years: int) -> str:
    """Color a multi-year total by its yearly average so the bands keep their meaning."""
    return band_color(kind, ceil(total / years) if years else None)
