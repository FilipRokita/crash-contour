from collections import Counter
from collections.abc import Callable, Iterable
from dataclasses import dataclass, replace
from itertools import groupby

from ..domain.models import AnnualStats, Event, EventKind, Match, MatchStatus


@dataclass(frozen=True, slots=True)
class Coverage:
    records: int
    distinct: int
    duplicates: int
    assigned: int
    eligible: int
    by_status: dict[str, int]
    by_method: dict[str, int]
    by_year_region_kind: list[dict]

    @property
    def assigned_share(self) -> float:
        return self.assigned / self.distinct if self.distinct else 0

    @property
    def eligible_share(self) -> float:
        return self.assigned / self.eligible if self.eligible else 0


def aggregate(
    sorted_events: Iterable[Event],
    assign: Callable[[Event], Match],
    years: tuple[int, ...],
    certified: set[tuple[str, int]],
) -> tuple[tuple[AnnualStats, ...], Coverage]:
    counts: Counter[tuple[str, int, EventKind]] = Counter()
    statuses: Counter[str] = Counter()
    methods: Counter[str] = Counter()
    breakdown: Counter[tuple[int, str, str, str]] = Counter()
    records = 0
    for _, group in groupby(sorted_events, key=lambda event: event.id):
        event = None
        conflict = False
        for record in group:
            records += 1
            if event is None:
                event = record
            else:
                conflict |= record != event
        if event is None:
            continue
        if conflict or event.year not in years:
            event = replace(event, kind=None)
        match = assign(event)
        statuses[match.status.value] += 1
        breakdown[
            event.year or 0, event.region or "unknown", event.kind or "unknown", match.status
        ] += 1
        if match.segment_id is not None and event.year is not None and event.kind is not None:
            counts[match.segment_id, event.year, event.kind] += 1
            if match.method:
                methods[match.method] += 1

    pairs = {(segment, year) for segment, year, _ in counts} | certified
    rows = tuple(
        AnnualStats(
            segment,
            year,
            counts[segment, year, EventKind.CRASH],
            counts[segment, year, EventKind.COLLISION],
            (segment, year) in certified,
        )
        for segment, year in sorted(pairs)
    )
    distinct = sum(statuses.values())
    coverage = Coverage(
        records,
        distinct,
        records - distinct,
        statuses[MatchStatus.ASSIGNED],
        statuses[MatchStatus.ASSIGNED] + statuses[MatchStatus.AMBIGUOUS],
        dict(sorted(statuses.items())),
        dict(sorted(methods.items())),
        [
            {"year": year, "region": region, "kind": kind, "status": status, "count": count}
            for (year, region, kind, status), count in sorted(breakdown.items())
        ],
    )
    return rows, coverage
