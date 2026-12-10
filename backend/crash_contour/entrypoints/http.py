from dataclasses import asdict
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Path, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.exc import SQLAlchemyError
from starlette.middleware.gzip import GZipMiddleware

from ..application.ports import DatasetReader
from ..domain.models import (
    ALL,
    BANDS,
    AnnualStats,
    EventKind,
    PeriodStats,
    average_color,
    band_color,
    combine,
)
from ..infrastructure.postgres import PostgresDatasets, engine_for
from .settings import Settings

SnapshotId = Annotated[str, Path(pattern=r"^[a-f0-9]{64}$")]
Year = Annotated[int, Path(ge=1900, le=2100)]
SegmentId = Annotated[str, Path(pattern=r"^[A-Za-z0-9._-]{1,64}$")]


class LegendBand(BaseModel):
    label: str
    color: str


LEGENDS = {
    kind: [LegendBand(label=label, color=color) for _, label, color in bands]
    for kind, bands in BANDS.items()
}


class Manifest(BaseModel):
    id: str
    years: list[int]
    traffic_edition: str
    demo: bool
    segment_count: int
    legends: dict[str, list[LegendBand]]


class SegmentProperties(BaseModel):
    road: str
    name: str
    length_km: float
    start_m: int | None
    end_m: int | None
    region: str
    aadt: int | None
    measurement_year: int | None


class LineGeometry(BaseModel):
    type: Literal["LineString"]
    coordinates: list[tuple[float, float]]


class MultiLineGeometry(BaseModel):
    type: Literal["MultiLineString"]
    coordinates: list[list[tuple[float, float]]]


class Feature(BaseModel):
    type: Literal["Feature"]
    id: str
    geometry: Annotated[LineGeometry | MultiLineGeometry, Field(discriminator="type")]
    properties: SegmentProperties


class GeometryCollection(BaseModel):
    type: Literal["FeatureCollection"]
    features: list[Feature]


class AnnualResult(BaseModel):
    segment_id: str
    # None means no reliable count: an unverified segment-year with no assigned events.
    crashes: int | None
    collisions: int | None
    total: int | None
    verified: bool
    crash_color: str
    collision_color: str
    total_color: str
    crash_rate: float | None
    collision_rate: float | None
    # Set for multi-year totals: how many reliable years were summed.
    years_counted: int | None = None


class ComparisonYear(BaseModel):
    dataset: str
    year: int
    statistics: list[AnnualResult]


class PeriodSummary(BaseModel):
    dataset: str
    years: list[int]
    statistics: list[AnnualResult]


class YearCount(BaseModel):
    year: int
    # None means no reliable count for that segment-year, never zero.
    crashes: int | None
    collisions: int | None
    total: int | None


class SegmentHistory(BaseModel):
    dataset: str
    segment_id: str
    years: list[YearCount]


def _reliable(count: int, verified: bool) -> int | None:
    return count or (0 if verified else None)


def _annual_result(row: dict) -> AnnualResult:
    stats = AnnualStats(
        row["segment_id"],
        row["year"],
        row["crashes"],
        row["collisions"],
        row["verified"],
    )
    crash_rate, collision_rate = stats.rates(
        length_km=row["length_km"], aadt=row["aadt"], measurement_year=row["measurement_year"]
    )
    crashes = _reliable(stats.crashes, stats.verified)
    collisions = _reliable(stats.collisions, stats.verified)
    total = _reliable(stats.crashes + stats.collisions, stats.verified)
    return AnnualResult(
        segment_id=stats.segment_id,
        crashes=crashes,
        collisions=collisions,
        verified=stats.verified,
        crash_rate=crash_rate,
        collision_rate=collision_rate,
        crash_color=band_color(EventKind.CRASH, crashes),
        collision_color=band_color(EventKind.COLLISION, collisions),
        total=total,
        total_color=band_color(ALL, total),
    )


def _period_result(period: PeriodStats) -> AnnualResult:
    years = period.years_counted
    crashes, collisions, total = (
        (period.crashes, period.collisions, period.total) if years else (None, None, None)
    )
    return AnnualResult(
        segment_id=period.segment_id,
        crashes=crashes,
        collisions=collisions,
        total=total,
        verified=period.verified,
        crash_color=average_color(EventKind.CRASH, period.crashes, years),
        collision_color=average_color(EventKind.COLLISION, period.collisions, years),
        total_color=average_color(ALL, period.total, years),
        crash_rate=None,
        collision_rate=None,
        years_counted=years,
    )


def create_app(reader: DatasetReader | None = None) -> FastAPI:
    app = FastAPI(
        title="Crash Contour",
        version="1.0.0",
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )

    app.add_middleware(GZipMiddleware, minimum_size=1024)

    def repository() -> DatasetReader:
        if reader is not None:
            return reader
        url = Settings().database_url
        if not url:
            raise HTTPException(503, "The dataset service is not configured")
        return PostgresDatasets(engine_for(url))

    @app.exception_handler(SQLAlchemyError)
    async def database_error(_request, _error):
        return JSONResponse(status_code=503, content={"detail": "Dataset temporarily unavailable"})

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/api/dataset", response_model=Manifest | None)
    def manifest(response: Response) -> Manifest | None:
        dataset = repository().current()
        response.headers["Cache-Control"] = "public, max-age=0, s-maxage=60"
        if dataset is None:
            return None
        return Manifest(**asdict(dataset), legends=LEGENDS)

    @app.get("/api/datasets/{dataset}/segments")
    def geometry(dataset: SnapshotId, response: Response) -> GeometryCollection:
        features = repository().geometry(dataset)
        if features is None:
            raise HTTPException(404, "Dataset not found")
        response.headers["Cache-Control"] = "public, max-age=3600, immutable"
        return GeometryCollection.model_validate(
            {"type": "FeatureCollection", "features": features}
        )

    @app.get("/api/datasets/{dataset}/years/{year}")
    def year(dataset: SnapshotId, year: Year, response: Response) -> ComparisonYear:
        statistics = repository().annual(dataset, year)
        if statistics is None:
            raise HTTPException(404, "Year not found in this dataset")
        response.headers["Cache-Control"] = "public, max-age=3600, immutable"
        return ComparisonYear(
            dataset=dataset, year=year, statistics=[_annual_result(row) for row in statistics]
        )

    @app.get("/api/datasets/{dataset}/summary")
    def summary(dataset: SnapshotId, response: Response) -> PeriodSummary:
        rows = repository().all_years(dataset)
        if rows is None:
            raise HTTPException(404, "Dataset not found")
        response.headers["Cache-Control"] = "public, max-age=3600, immutable"
        stats = [AnnualStats(**row) for row in rows]
        return PeriodSummary(
            dataset=dataset,
            years=sorted({item.year for item in stats}),
            statistics=[_period_result(period) for period in combine(stats)],
        )

    @app.get("/api/datasets/{dataset}/segments/{segment}/history")
    def history(dataset: SnapshotId, segment: SegmentId, response: Response) -> SegmentHistory:
        rows = repository().history(dataset, segment)
        if rows is None:
            raise HTTPException(404, "Segment not found in this dataset")
        response.headers["Cache-Control"] = "public, max-age=3600, immutable"
        years = []
        for item in (AnnualStats(**row) for row in rows):
            years.append(
                YearCount(
                    year=item.year,
                    crashes=_reliable(item.crashes, item.verified),
                    collisions=_reliable(item.collisions, item.verified),
                    total=_reliable(item.crashes + item.collisions, item.verified),
                )
            )
        return SegmentHistory(dataset=dataset, segment_id=segment, years=years)

    return app
