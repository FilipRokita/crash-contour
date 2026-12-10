from dataclasses import replace

from backend.crash_contour.application.ingest import aggregate
from backend.crash_contour.domain.matching import Matcher
from backend.crash_contour.domain.models import AnnualStats, Event, EventKind, MatchStatus, Segment


def segment(identifier: str, start: int, end: int) -> Segment:
    return Segment(identifier, "A4", "Example", (end - start) / 1000, start, end, "02", {})


def test_boundaries_and_historical_corroboration():
    matcher = Matcher([segment("one", 0, 1000), segment("two", 1000, 2000)], lambda *_: 10)
    event = Event("1", 2020, "02", EventKind.CRASH, "A4", 1000)
    assert matcher.match(event).segment_id == "two"
    assert matcher.match(replace(event, kilometre_m=2000)).segment_id == "two"
    older = replace(event, year=2018)
    assert matcher.match(older).status == MatchStatus.MISSING_LOCATION
    assert matcher.match(replace(older, point=(17, 51))).segment_id == "two"


def test_conflicting_gps_and_overlapping_intervals():
    event = Event("1", 2021, "02", EventKind.CRASH, "A4", 900, (17, 51))
    matcher = Matcher([segment("one", 0, 1000)], lambda *_: 500)
    assert matcher.match(event).status == MatchStatus.AMBIGUOUS
    matcher = Matcher([segment("one", 0, 1000), segment("two", 500, 1500)], lambda *_: 10)
    assert matcher.match(event).status == MatchStatus.AMBIGUOUS


def test_duplicates_conflicts_and_unobserved_counts():
    matcher = Matcher([segment("one", 0, 1000)], lambda *_: 10)
    event = Event("1", 2020, "02", EventKind.CRASH, "A4", 900)
    conflict = replace(event, id="2")
    stats, coverage = aggregate(
        [event, event, conflict, replace(conflict, kind=EventKind.COLLISION)],
        matcher.match,
        (2020,),
        set(),
    )
    assert stats == (AnnualStats("one", 2020, 1, 0, False),)
    assert (coverage.records, coverage.distinct, coverage.duplicates, coverage.assigned) == (
        4,
        2,
        2,
        1,
    )
    assert coverage.by_status == {"assigned": 1, "invalid": 1}


def test_exposure_requires_certification_and_matching_year():
    stats = AnnualStats("one", 2020, 4, 0, True)
    assert stats.rates(length_km=2, aadt=20_000, measurement_year=2020) == (
        400_000_000 / (2 * 20_000 * 366),
        0,
    )
    assert stats.rates(length_km=2, aadt=20_000, measurement_year=2021) == (None, None)
    assert replace(stats, verified=False).rates(
        length_km=2, aadt=20_000, measurement_year=2020
    ) == (None, None)


def test_combine_sums_only_reliable_years():
    from backend.crash_contour.domain.models import average_color, combine

    stats = [
        AnnualStats("one", 2020, 4, 6, True),
        AnnualStats("one", 2021, 0, 0, False),
        AnnualStats("one", 2022, 1, 0, False),
        AnnualStats("two", 2020, 0, 0, False),
    ]
    one, two = combine(stats)
    assert (one.years_counted, one.crashes, one.collisions, one.total) == (2, 5, 6, 11)
    assert one.verified
    assert (two.years_counted, two.total, two.verified) == (0, 0, False)
    # 5 crashes over 2 years average 2.5, which rounds up into the 3-5 band.
    assert average_color("crash", 5, 2) == "#f7b733"
    assert average_color("crash", 0, 0) == "#51586c"
