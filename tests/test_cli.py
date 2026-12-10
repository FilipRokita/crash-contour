from backend.crash_contour.domain.matching import Matcher
from backend.crash_contour.entrypoints.cli import _identity


def test_snapshot_identity_follows_every_setting(tmp_path):
    path = tmp_path / "events.csv"
    path.write_text("id\n")

    def identity(years=(2020,), gps=None, reference=frozenset({2020, 2021})):
        matcher = Matcher([], lambda *_: 0, reference_years=reference)
        return _identity([path], years, gps, matcher)

    assert identity() == identity()
    assert len({identity(), identity(years=(2021,)), identity(gps=20)}) == 3
    assert identity() != identity(reference=frozenset({2025}))
