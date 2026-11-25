import io
import tarfile

import pytest

from backend.crash_contour.domain.models import EventKind
from backend.crash_contour.infrastructure.files import chainage, events_from, road_number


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
