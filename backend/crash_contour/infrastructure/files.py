import csv
import hashlib
import json
import re
import sqlite3
import tarfile
import tempfile
import unicodedata
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from decimal import Decimal, InvalidOperation
from math import isfinite
from pathlib import Path

from lxml import etree
from pyproj import Transformer
from shapefile import Reader
from shapely import force_2d, to_geojson
from shapely.geometry import Point, shape
from shapely.ops import transform

from ..domain.models import Event, EventKind, Segment

IMPACT_CODES = {"RL", "RC", "ZM", "ZC"}
GPR_EDITION = "2020/21"
REGIONS = {
    "DOLNOSLASKIE": "02",
    "KUJAWSKOPOMORSKIE": "04",
    "LUBELSKIE": "06",
    "LUBUSKIE": "08",
    "LODZKIE": "10",
    "MALOPOLSKIE": "12",
    "MAZOWIECKIE": "14",
    "OPOLSKIE": "16",
    "PODKARPACKIE": "18",
    "PODLASKIE": "20",
    "POMORSKIE": "22",
    "SLASKIE": "24",
    "SWIETOKRZYSKIE": "26",
    "WARMINSKOMAZURSKIE": "28",
    "WIELKOPOLSKIE": "30",
    "ZACHODNIOPOMORSKIE": "32",
}


def road_number(value: str) -> str | None:
    text = re.sub(r"\s+", "", value.upper()).removeprefix("DK")
    match = re.fullmatch(r"([AS]?)(\d{1,3})", text)
    if not match or not int(match[2]):
        return None
    return f"{match[1]}{int(match[2])}"


def chainage(value: str) -> int | None:
    text = value.strip().replace(",", ".")
    match = re.fullmatch(r"(\d+)\+(\d{1,3})", text)
    try:
        distance = Decimal(match[1]) * 1000 + Decimal(match[2]) if match else Decimal(text) * 1000
    except InvalidOperation:
        return None
    return round(distance) if distance.is_finite() and 0 <= distance < 10_000_000 else None


def _region(values: dict[str, str]) -> str:
    code = values.get("KOD_GUS", "")[:2]
    if code in REGIONS.values():
        return code
    name = unicodedata.normalize(
        "NFKD", values.get("WOJ", "").upper().replace("Ł", "L").removeprefix("WOJ.")
    )
    return REGIONS.get(re.sub("[^A-Z]", "", name), "")


def _point(longitude: str, latitude: str) -> tuple[float, float] | None:
    try:
        x = float(longitude.replace(",", "."))
        y = float(latitude.replace(",", "."))
    except ValueError:
        return None
    return (x, y) if 14 <= x <= 25 and 49 <= y <= 55.2 else None


def _reported_coordinate(value: str) -> str:
    match = re.fullmatch(r"(\d{1,2})\*(\d{1,2})'(\d{1,3})", value)
    if not match:
        return value
    degrees, minutes, tenths = map(int, match.groups())
    if minutes >= 60 or tenths >= 600:
        return ""
    return str(degrees + minutes / 60 + tenths / 36_000)


def _xml(stream, prefix: str) -> Iterator[Event]:
    context = etree.iterparse(
        stream,
        events=("end",),
        tag="{*}ZDARZENIE",
        load_dtd=False,
        resolve_entities=False,
        no_network=True,
    )
    ordinal = 0
    for _, element in context:
        if ordinal == 0 and element.getroottree().docinfo.doctype:
            raise ValueError("XML document type declarations are not supported")
        ordinal += 1

        def field(name: str, element=element) -> str:
            return (element.findtext("{*}" + name) or "").strip()

        date = field("DATA_ZDARZ") or field("DATA_ZDARZENIA")
        year = int(date[:4]) if len(date) >= 10 and date[:4].isdecimal() else None
        impact = {item.text for item in element.iter("{*}STUC_KOD") if item.text}
        event_id = field("ID")
        kind = (
            EventKind.CRASH
            if impact & IMPACT_CODES
            else EventKind.COLLISION
            if not impact
            else None
        )
        yield Event(
            event_id or f"missing:{prefix}:{ordinal}",
            year,
            _region({"KOD_GUS": field("KOD_GUS"), "WOJ": field("WOJ")}),
            kind if event_id else None,
            road_number(field("ZSSD_KOD")),
            chainage(field("KM_HM")),
            _point(
                _reported_coordinate(field("WSP_GPS_X")), _reported_coordinate(field("WSP_GPS_Y"))
            ),
        )
        element.clear()
        while element.getprevious() is not None:
            del element.getparent()[0]
    if not ordinal and context.root is not None and context.root.getroottree().docinfo.doctype:
        raise ValueError("XML document type declarations are not supported")


def _csv_events(path: Path) -> Iterator[Event]:
    with path.open(encoding="utf-8-sig", newline="") as stream:
        rows = csv.DictReader(stream)
        required = {"id", "year", "region", "kind", "road", "chainage_km"}
        if not required.issubset(rows.fieldnames or []):
            raise ValueError("Event CSV requires id, year, region, kind, road and chainage_km")
        for ordinal, row in enumerate(rows, start=2):
            if None in row or None in row.values():
                raise ValueError(f"Event CSV row {ordinal} does not match the header")
            year = row["year"].strip()
            kind = row["kind"].strip().lower()
            event_id = row["id"].strip()
            yield Event(
                event_id or f"missing:csv:{ordinal}",
                int(year) if year.isdecimal() else None,
                row["region"].strip().zfill(2) if row["region"].strip() else "",
                EventKind(kind) if event_id and kind in EventKind else None,
                road_number(row["road"]),
                chainage(row["chainage_km"]),
                _point(row.get("longitude", ""), row.get("latitude", "")),
            )


def events_from(path: Path) -> Iterator[Event]:
    if path.suffix.lower() == ".csv":
        yield from _csv_events(path)
    elif path.suffix.lower() == ".xml":
        with path.open("rb") as stream:
            yield from _xml(stream, "1")
    elif path.name.endswith((".tar.xz", ".tar.gz", ".tar")):
        with tarfile.open(path, "r|*") as archive:
            for index, member in enumerate(archive):
                if member.isfile() and member.name.lower().endswith(".xml"):
                    with archive.extractfile(member) as stream:
                        yield from _xml(stream, str(index))
    else:
        raise ValueError("Event input must be CSV, XML, or a tar archive of XML files")


@contextmanager
def sort_events(events: Iterable[Event]) -> Iterator[Iterator[Event]]:
    with tempfile.TemporaryDirectory(prefix="event-sort-") as directory:
        db = sqlite3.connect(Path(directory) / "events")
        try:
            db.execute("CREATE TABLE events (id TEXT, payload TEXT)")
            db.executemany(
                "INSERT INTO events VALUES (?, ?)",
                (
                    (
                        e.id,
                        json.dumps(
                            (e.id, e.year, e.region, e.kind, e.road, e.kilometre_m, e.point),
                            separators=(",", ":"),
                        ),
                    )
                    for e in events
                ),
            )
            db.commit()
            cursor = db.execute("SELECT payload FROM events ORDER BY id")
            yield map(_decode_event, cursor)
        finally:
            db.close()


def _decode_event(row) -> Event:
    identifier, year, region, kind, road, metre, point = json.loads(row[0])
    return Event(
        identifier,
        year,
        region,
        EventKind(kind) if kind else None,
        road,
        metre,
        tuple(point) if point else None,
    )


def _traffic(path: Path) -> dict[str, tuple[int, int | None]]:
    result = {}
    with path.open(encoding="utf-8-sig", newline="") as stream:
        rows = csv.reader(stream)
        first = next(rows, [])
        if {"segment_id", "aadt"}.issubset(first):
            for number, row in enumerate(rows, start=2):
                if not any(cell.strip() for cell in row):
                    continue
                if len(row) != len(first):
                    raise ValueError(f"Traffic CSV row {number} does not match the header")
                item = dict(zip(first, row, strict=True))
                value = item["aadt"].strip()
                year = item.get("measurement_year", "").strip()
                if not value:
                    continue
                if not value.isdecimal() or (year and not year.isdecimal()):
                    raise ValueError(f"Traffic CSV row {number} has an invalid aadt or year")
                if int(value) > 0:
                    result[item["segment_id"].strip()] = (int(value), int(year) if year else None)
        elif first and first[0] == "Field1":
            for row in rows:
                if len(row) > 7 and re.fullmatch(r"\d{5,6}", row[0]) and row[7].isdigit():
                    if int(row[7]) > 0:
                        result[row[0]] = (int(row[7]), None)
        else:
            raise ValueError("Traffic CSV requires segment_id and aadt or the GPR sheet export")
    if not result:
        raise ValueError("Traffic CSV contains no usable measurements")
    return result


def network_from(
    path: Path,
    traffic_path: Path,
    errata_path: Path | None,
) -> tuple[tuple[Segment, ...], dict[str, object]]:
    traffic = _traffic(traffic_path)
    if errata_path:
        traffic.update(_traffic(errata_path))
    to_wgs = Transformer.from_crs(2180, 4326, always_xy=True)
    to_metric = Transformer.from_crs(4326, 2180, always_xy=True)
    if path.suffix.lower() == ".geojson":
        document = json.loads(path.read_text(encoding="utf-8"))
        records = ((item["properties"], shape(item["geometry"])) for item in document["features"])
    elif path.suffix.lower() == ".shp":
        reader = Reader(str(path), encoding="utf-8")
        records = (
            (
                item.record.as_dict(),
                transform(to_wgs.transform, shape(item.shape.__geo_interface__)),
            )
            for item in reader.iterShapeRecords()
        )
    else:
        raise ValueError("Network must be GPR 2020/21 SHP or normalized GeoJSON")

    segments = []
    shapes = {}
    for properties, geometry in records:
        segment_id = str(properties.get("segment_id", properties.get("NR2020", ""))).strip()
        label = str(properties.get("road", properties.get("NRDROGI", "")))
        # The survey suffix identifies a section, bypass or measurement series.
        # The event road field uses the national route, without the survey suffix.
        primary = re.split(r"[/;]", label, maxsplit=1)[0].strip()
        road = road_number(re.sub(r"(?<=\d)[a-zA-Z]$", "", primary))
        if not road:
            continue
        length = float(properties.get("length_km", properties.get("DL_ODC", 0)))
        if (
            not segment_id
            or segment_id in shapes
            or geometry.is_empty
            or geometry.geom_type not in {"LineString", "MultiLineString"}
            or not isfinite(length)
            or length <= 0
        ):
            raise ValueError("Network contains an invalid or duplicate segment")
        aadt, year = traffic.get(segment_id, (None, None))
        metric = transform(to_metric.transform, force_2d(geometry))
        simplified = transform(to_wgs.transform, metric.simplify(12, preserve_topology=True))
        min_x, min_y, max_x, max_y = simplified.bounds
        if not (14 <= min_x <= max_x <= 25 and 49 <= min_y <= max_y <= 55.2):
            raise ValueError("Road geometry lies outside the expected Polish WGS84 bounds")
        start = chainage(str(properties.get("start_km", properties.get("PIKP", ""))))
        end = chainage(str(properties.get("end_km", properties.get("PIKK", ""))))
        if start is None or end is None or start >= end:
            start = end = None
        segments.append(
            Segment(
                segment_id,
                road,
                str(properties.get("name", properties.get("NAZWA_ODC", road))),
                length,
                start,
                end,
                str(properties.get("region", properties.get("NR_WOJ", ""))).strip().zfill(2),
                json.loads(to_geojson(simplified)),
                aadt,
                year,
            )
        )
        shapes[segment_id] = metric
    if not segments:
        raise ValueError("Network contains no usable segments")
    return tuple(segments), shapes


def distance_to(shapes: dict[str, object]):
    to_metric = Transformer.from_crs(4326, 2180, always_xy=True)

    def distance(segment: Segment, point: tuple[float, float]) -> float:
        return shapes[segment.id].distance(Point(*to_metric.transform(*point)))

    return distance


def certify(path: Path | None) -> set[tuple[str, int]]:
    if path is None:
        return set()
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return {(row["segment_id"].strip(), int(row["year"])) for row in csv.DictReader(stream)}


def fingerprint(paths: Iterable[Path | None], configuration: str) -> str:
    digest = hashlib.sha256(configuration.encode())
    for path in paths:
        if path is None:
            digest.update(b"\0")
        else:
            with path.open("rb") as stream:
                digest.update(hashlib.file_digest(stream, "sha256").digest())
            if path.suffix.lower() == ".shp":
                for suffix in (".shx", ".dbf", ".prj"):
                    sidecar = path.with_suffix(suffix)
                    if sidecar.exists():
                        with sidecar.open("rb") as stream:
                            digest.update(hashlib.file_digest(stream, "sha256").digest())
    return digest.hexdigest()
