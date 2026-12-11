from dataclasses import asdict
from functools import lru_cache

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from ..application.ports import DatasetInfo, Snapshot
from ..domain.models import AnnualStats

DATASET_WRITE_LOCK = 1968629101

metadata = sa.MetaData()
datasets = sa.Table(
    "datasets",
    metadata,
    sa.Column("id", sa.String(64), primary_key=True),
    sa.Column("years", sa.ARRAY(sa.Integer), nullable=False),
    sa.Column("traffic_edition", sa.String(32), nullable=False),
    sa.Column("demo", sa.Boolean, nullable=False),
    sa.Column("state", sa.String(8), nullable=False),
    sa.Column(
        "activated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
    ),
    sa.CheckConstraint("state IN ('active', 'previous', 'archived')"),
)
sa.Index(
    "unique_dataset_state",
    datasets.c.state,
    unique=True,
    postgresql_where=datasets.c.state.in_(("active", "previous")),
)
segments = sa.Table(
    "segments",
    metadata,
    sa.Column("dataset_id", sa.ForeignKey("datasets.id", ondelete="CASCADE"), primary_key=True),
    sa.Column("id", sa.String(32), primary_key=True),
    sa.Column("road", sa.String(12), nullable=False),
    sa.Column("name", sa.Text, nullable=False),
    sa.Column("length_km", sa.Float, nullable=False),
    sa.Column("start_m", sa.Integer),
    sa.Column("end_m", sa.Integer),
    sa.Column("region", sa.String(12), nullable=False),
    sa.Column("geometry", JSONB, nullable=False),
    sa.Column("aadt", sa.Integer),
    sa.Column("measurement_year", sa.Integer),
    sa.CheckConstraint("length_km > 0 AND (aadt IS NULL OR aadt > 0)"),
)
annual = sa.Table(
    "annual_statistics",
    metadata,
    sa.Column("dataset_id", sa.String(64), primary_key=True),
    sa.Column("segment_id", sa.String(32), primary_key=True),
    sa.Column("year", sa.Integer, primary_key=True),
    sa.Column("crashes", sa.Integer, nullable=False),
    sa.Column("collisions", sa.Integer, nullable=False),
    sa.Column("verified", sa.Boolean, nullable=False),
    sa.ForeignKeyConstraint(
        ["dataset_id", "segment_id"],
        ["segments.dataset_id", "segments.id"],
        ondelete="CASCADE",
    ),
    sa.CheckConstraint("crashes >= 0 AND collisions >= 0"),
)
sa.Index("annual_dataset_year", annual.c.dataset_id, annual.c.year)


@lru_cache(maxsize=4)
def engine_for(url: str) -> sa.Engine:
    url = sa.make_url(url).set(drivername="postgresql+psycopg")
    return sa.create_engine(
        url,
        pool_pre_ping=True,
        pool_size=2,
        max_overflow=2,
        connect_args={"connect_timeout": 8, "prepare_threshold": None},
    )


def lock_dataset_writes(conn: sa.Connection) -> None:
    conn.execute(sa.select(sa.func.pg_advisory_xact_lock(DATASET_WRITE_LOCK)))


class PostgresDatasets:
    def __init__(self, engine: sa.Engine) -> None:
        self.engine = engine

    def current(self) -> DatasetInfo | None:
        count = (
            sa.select(sa.func.count())
            .select_from(segments)
            .where(segments.c.dataset_id == datasets.c.id)
            .scalar_subquery()
        )
        statement = sa.select(datasets, count.label("segment_count")).where(
            datasets.c.state == "active"
        )
        with self.engine.connect() as conn:
            row = conn.execute(statement).mappings().one_or_none()
            if not row:
                return None
            return DatasetInfo(
                row["id"],
                tuple(row["years"]),
                row["traffic_edition"],
                row["demo"],
                row["segment_count"],
            )

    def geometry(self, snapshot_id: str) -> list[dict] | None:
        statement = (
            sa.select(segments)
            .where(segments.c.dataset_id == snapshot_id)
            .order_by(segments.c.road, segments.c.start_m, segments.c.id)
        )
        with self.engine.connect() as conn:
            rows = conn.execute(statement).mappings()
            return [
                {
                    "type": "Feature",
                    "id": row["id"],
                    "geometry": row["geometry"],
                    "properties": {
                        key: row[key]
                        for key in (
                            "road",
                            "name",
                            "length_km",
                            "start_m",
                            "end_m",
                            "region",
                            "aadt",
                            "measurement_year",
                        )
                    },
                }
                for row in rows
            ] or None

    def annual(self, snapshot_id: str, year: int) -> list[dict] | None:
        with self.engine.connect() as conn:
            accepted = conn.scalar(
                sa.select(datasets.c.id).where(
                    datasets.c.id == snapshot_id, year == sa.any_(datasets.c.years)
                )
            )
            if not accepted:
                return None
            statement = (
                sa.select(
                    annual, segments.c.length_km, segments.c.aadt, segments.c.measurement_year
                )
                .join(
                    segments,
                    sa.and_(
                        annual.c.dataset_id == segments.c.dataset_id,
                        annual.c.segment_id == segments.c.id,
                    ),
                )
                .where(annual.c.dataset_id == snapshot_id, annual.c.year == year)
                .order_by(annual.c.segment_id)
            )
            result = []
            for row in conn.execute(statement).mappings():
                stats = AnnualStats(
                    row["segment_id"],
                    row["year"],
                    row["crashes"],
                    row["collisions"],
                    row["verified"],
                )
                result.append(
                    {
                        **asdict(stats),
                        "length_km": row["length_km"],
                        "aadt": row["aadt"],
                        "measurement_year": row["measurement_year"],
                    }
                )
            return result

    def all_years(self, snapshot_id: str) -> list[dict] | None:
        with self.engine.connect() as conn:
            if not conn.scalar(sa.select(datasets.c.id).where(datasets.c.id == snapshot_id)):
                return None
            statement = (
                sa.select(annual)
                .where(annual.c.dataset_id == snapshot_id)
                .order_by(annual.c.segment_id, annual.c.year)
            )
            return [
                asdict(
                    AnnualStats(
                        row["segment_id"],
                        row["year"],
                        row["crashes"],
                        row["collisions"],
                        row["verified"],
                    )
                )
                for row in conn.execute(statement).mappings()
            ]

    def history(self, snapshot_id: str, segment_id: str) -> list[dict] | None:
        with self.engine.connect() as conn:
            statement = (
                sa.select(annual)
                .where(annual.c.dataset_id == snapshot_id, annual.c.segment_id == segment_id)
                .order_by(annual.c.year)
            )
            rows = [
                asdict(
                    AnnualStats(
                        row["segment_id"],
                        row["year"],
                        row["crashes"],
                        row["collisions"],
                        row["verified"],
                    )
                )
                for row in conn.execute(statement).mappings()
            ]
            if rows:
                return rows
            # A segment without a single count is still a known segment: every year is n/a.
            known = conn.scalar(
                sa.select(segments.c.id).where(
                    segments.c.dataset_id == snapshot_id, segments.c.id == segment_id
                )
            )
            return [] if known else None

    def publish(self, snapshot: Snapshot) -> bool:
        with self.engine.begin() as conn:
            lock_dataset_writes(conn)
            if conn.scalar(sa.select(datasets.c.id).where(datasets.c.id == snapshot.id)):
                return False
            conn.execute(
                datasets.insert().values(
                    id=snapshot.id,
                    years=list(snapshot.years),
                    traffic_edition=snapshot.traffic_edition,
                    demo=snapshot.demo,
                    state="archived",
                )
            )
            for table, rows in ((segments, snapshot.segments), (annual, snapshot.statistics)):
                for offset in range(0, len(rows), 1000):
                    conn.execute(
                        table.insert(),
                        [
                            {"dataset_id": snapshot.id, **asdict(row)}
                            for row in rows[offset : offset + 1000]
                        ],
                    )
            self._activate(conn, snapshot.id)
            self._prune(conn)
            return True

    def rollback(self) -> bool:
        with self.engine.begin() as conn:
            lock_dataset_writes(conn)
            previous = conn.scalar(sa.select(datasets.c.id).where(datasets.c.state == "previous"))
            if previous is None:
                return False
            self._activate(conn, previous)
            return True

    def prune(self) -> int:
        with self.engine.begin() as conn:
            lock_dataset_writes(conn)
            return self._prune(conn)

    @staticmethod
    def _prune(conn: sa.Connection) -> int:
        return conn.execute(datasets.delete().where(datasets.c.state == "archived")).rowcount

    @staticmethod
    def _activate(conn: sa.Connection, snapshot_id: str) -> None:
        conn.execute(
            datasets.update().where(datasets.c.state == "previous").values(state="archived")
        )
        conn.execute(datasets.update().where(datasets.c.state == "active").values(state="previous"))
        conn.execute(
            datasets.update()
            .where(datasets.c.id == snapshot_id)
            .values(
                state="active",
                activated_at=sa.func.now(),
            )
        )
