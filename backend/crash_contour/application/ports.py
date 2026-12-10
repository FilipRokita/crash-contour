from dataclasses import dataclass
from typing import Protocol

from ..domain.models import AnnualStats, Segment


@dataclass(frozen=True, slots=True)
class Snapshot:
    id: str
    years: tuple[int, ...]
    traffic_edition: str
    demo: bool
    segments: tuple[Segment, ...]
    statistics: tuple[AnnualStats, ...]


@dataclass(frozen=True, slots=True)
class DatasetInfo:
    id: str
    years: tuple[int, ...]
    traffic_edition: str
    demo: bool
    segment_count: int


class DatasetReader(Protocol):
    def current(self) -> DatasetInfo | None: ...
    def geometry(self, snapshot_id: str) -> list[dict] | None: ...
    def annual(self, snapshot_id: str, year: int) -> list[dict] | None: ...
    def all_years(self, snapshot_id: str) -> list[dict] | None: ...
    def history(self, snapshot_id: str, segment_id: str) -> list[dict] | None: ...
