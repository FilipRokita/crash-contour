import io
import json
import tarfile

import pytest

from backend.crash_contour.domain.models import EventKind
from backend.crash_contour.infrastructure.files import (
    chainage,
    events_from,
    fingerprint,
    network_from,
    road_number,
)

EVENT_HEADER = "id,year,region,kind,road,chainage_km\n"


def write_network(tmp_path, ids=("1",), coordinates=((17.0, 51.0), (17.1, 51.1))):
    features = [
        {
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": coordinates},
            "properties": {
                "segment_id": segment_id,
                "road": "A4",
                "name": "Example",
                "length_km": 10,
                "start_km": "0",
                "end_km": "10",
                "region": "02",
            },
        }
        for segment_id in ids
    ]
    path = tmp_path / "network.geojson"
    path.write_text(json.dumps({"type": "FeatureCollection", "features": features}))
    return path


def traffic_aadt(tmp_path, text):
    traffic = tmp_path / "traffic.csv"
    traffic.write_text(text)
    (segment,), _ = network_from(write_network(tmp_path), traffic, None)
    return segment.aadt


def test_streaming_xml_archive_never_extracts_members(tmp_path):
    archive = tmp_path / "events.tar.xz"
    contents = b"""<root><ZDARZENIE><ID>1</ID><DATA_ZDARZ>2020-01-01</DATA_ZDARZ>
    <KOD_GUS>0200000</KOD_GUS><ZSSD_KOD>DK 08</ZSSD_KOD><KM_HM>12,340</KM_HM>
    <WSP_GPS_X>17*06'000</WSP_GPS_X><WSP_GPS_Y>51*30'000</WSP_GPS_Y>
    <GPS_X_GUS>24.90</GPS_X_GUS><GPS_Y_GUS>54.9</GPS_Y_GUS>
    <UCZESTNICY><OSOBA><STUC_KOD>RL</STUC_KOD></OSOBA></UCZESTNICY>
    </ZDARZENIE></root>"""
    with tarfile.open(archive, "w:xz") as stream:
        member = tarfile.TarInfo("../event.xml")
        member.size = len(contents)
        stream.addfile(member, io.BytesIO(contents))
    (event,) = events_from(archive)
    assert (event.year, event.region, event.road, event.kilometre_m, event.kind) == (
        2020,
        "02",
        "8",
        12340,
        EventKind.CRASH,
    )
    assert event.point == (17.1, 51.5)
    assert not (tmp_path.parent / "event.xml").exists()


def test_xml_dtd_is_rejected(tmp_path):
    path = tmp_path / "untrusted.xml"
    path.write_text('<!DOCTYPE root [<!ENTITY info "content">]><root/>')
    with pytest.raises(ValueError, match="document type"):
        list(events_from(path))


def test_numeric_normalization():
    assert chainage("12+030") == 12030
    assert chainage("NaN") is None
    assert road_number("S 008") == "S8"
    assert road_number("P1234D") is None


def test_fingerprint_does_not_require_a_projection_file(tmp_path):
    for suffix in (".shp", ".shx", ".dbf"):
        (tmp_path / f"roads{suffix}").write_bytes(b"data")
    before = fingerprint([tmp_path / "roads.shp"], "config")
    (tmp_path / "roads.prj").write_bytes(b"crs")
    assert fingerprint([tmp_path / "roads.shp"], "config") != before


def test_traffic_csv_skips_blank_rows_and_missing_values(tmp_path):
    assert traffic_aadt(tmp_path, "segment_id,aadt\n\n1,100\n") == 100
    assert traffic_aadt(tmp_path, "segment_id,aadt\n1,\n2,200\n") is None


def test_traffic_csv_reports_the_row_of_a_bad_value(tmp_path):
    with pytest.raises(ValueError, match="row 3.*aadt"):
        traffic_aadt(tmp_path, "segment_id,aadt\n2,200\n1,abc\n")
    with pytest.raises(ValueError, match="row 2"):
        traffic_aadt(tmp_path, "segment_id,aadt\n1\n")


def test_event_csv_reports_a_short_row(tmp_path):
    path = tmp_path / "events.csv"
    path.write_text(EVENT_HEADER + "1,2020\n")
    with pytest.raises(ValueError, match="row 2"):
        list(events_from(path))


def test_event_year_must_be_a_plain_number(tmp_path):
    path = tmp_path / "events.csv"
    path.write_text(EVENT_HEADER + "1,\u00b2,02,crash,A4,1\n")
    (event,) = events_from(path)
    assert event.year is None


def test_network_from_geojson_builds_segments(tmp_path):
    traffic = tmp_path / "traffic.csv"
    traffic.write_text("segment_id,aadt,measurement_year\n1,12000,2021\n")
    (segment,), shapes = network_from(write_network(tmp_path), traffic, None)
    assert (segment.id, segment.road, segment.region) == ("1", "A4", "02")
    assert (segment.start_m, segment.end_m) == (0, 10_000)
    assert (segment.aadt, segment.measurement_year) == (12_000, 2021)
    assert segment.geometry["type"] == "LineString"
    assert set(shapes) == {"1"}


def test_network_from_rejects_duplicate_segments(tmp_path):
    traffic = tmp_path / "traffic.csv"
    traffic.write_text("segment_id,aadt\n1,100\n")
    with pytest.raises(ValueError, match="duplicate"):
        network_from(write_network(tmp_path, ids=("1", "1")), traffic, None)


def test_network_from_rejects_geometry_outside_poland(tmp_path):
    traffic = tmp_path / "traffic.csv"
    traffic.write_text("segment_id,aadt\n1,100\n")
    network = write_network(tmp_path, coordinates=((2.0, 48.0), (2.1, 48.1)))
    with pytest.raises(ValueError, match="outside"):
        network_from(network, traffic, None)
