from calendar import isleap
from dataclasses import dataclass
from enum import StrEnum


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

    def rates(
        self, *, length_km: float, aadt: int | None, measurement_year: int | None
    ) -> tuple[float | None, float | None]:
        if not self.verified or measurement_year != self.year or not aadt or length_km <= 0:
            return None, None
        days = 366 if isleap(self.year) else 365
        exposure = days * length_km * aadt
        return self.crashes * 100_000_000 / exposure, self.collisions * 100_000_000 / exposure


# Shared fixed thresholds keep the same color meaningful across years.
BANDS = {
    EventKind.CRASH: [
        (0, "0", "#6c78a0"),
        (2, "1–2", "#f4e285"),
        (5, "3–5", "#f7b733"),
        (10, "6–10", "#f2762e"),
        (None, "11+", "#e03a52"),
    ],
    EventKind.COLLISION: [
        (0, "0", "#6c78a0"),
        (9, "1–9", "#f4e285"),
        (24, "10–24", "#f7b733"),
        (49, "25–49", "#f2762e"),
        (None, "50+", "#e03a52"),
    ],
}


def band_color(kind: EventKind, count: int | None) -> str:
    if count is None:
        return "#51586c"
    return next(color for upper, _, color in BANDS[kind] if upper is None or count <= upper)
