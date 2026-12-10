import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from backend.crash_contour.application.ports import DatasetInfo
from backend.crash_contour.entrypoints.http import create_app

SNAPSHOT = "a" * 64
FEATURE = {
    "type": "Feature",
    "id": "one",
    "geometry": {"type": "LineString", "coordinates": [[17.0, 51.0], [17.1, 51.1]]},
    "properties": {
        "road": "A4",
        "name": "Example",
        "length_km": 10.0,
        "start_m": 0,
        "end_m": 10_000,
        "region": "02",
        "aadt": 20_000,
        "measurement_year": 2021,
    },
}


def row(segment_id, crashes, collisions, verified):
    return {
        "segment_id": segment_id,
        "year": 2021,
        "crashes": crashes,
        "collisions": collisions,
        "verified": verified,
        "length_km": 10.0,
        "aadt": 20_000,
        "measurement_year": 2021,
    }


class FakeReader:
    def __init__(self, info=None, features=None, rows=None, error=None):
        self.info, self.features, self.rows, self.error = info, features, rows, error

    def current(self):
        if self.error:
            raise self.error
        return self.info

    def geometry(self, snapshot_id):
        return self.features

    def annual(self, snapshot_id, year):
        return self.rows


def client(reader):
    return TestClient(create_app(reader))


def test_manifest_without_a_dataset_is_null_and_briefly_cacheable():
    response = client(FakeReader()).get("/api/dataset")
    assert response.status_code == 200
    assert response.json() is None
    assert "s-maxage=60" in response.headers["cache-control"]


def test_manifest_lists_legends_for_both_event_kinds():
    info = DatasetInfo(SNAPSHOT, (2021,), "2020/21", False, 1)
    body = client(FakeReader(info=info)).get("/api/dataset").json()
    assert body["id"] == SNAPSHOT
    assert set(body["legends"]) == {"crash", "collision"}
    assert body["legends"]["crash"][0] == {"label": "0", "color": "#6c78a0"}


def test_geometry_is_immutable_and_missing_datasets_are_404():
    found = client(FakeReader(features=[FEATURE])).get(f"/api/datasets/{SNAPSHOT}/segments")
    assert found.status_code == 200
    assert "immutable" in found.headers["cache-control"]
    assert found.json()["features"][0]["id"] == "one"
    assert client(FakeReader()).get(f"/api/datasets/{SNAPSHOT}/segments").status_code == 404


def test_unverified_zero_is_unknown_and_verified_zero_is_zero():
    rows = [row("unverified", 3, 0, False), row("verified", 0, 0, True)]
    response = client(FakeReader(rows=rows)).get(f"/api/datasets/{SNAPSHOT}/years/2021")
    assert "immutable" in response.headers["cache-control"]
    unverified, verified = response.json()["statistics"]
    assert (unverified["crashes"], unverified["collisions"]) == (3, None)
    assert unverified["collision_color"] == "#51586c"
    assert (verified["crashes"], verified["collisions"]) == (0, 0)
    assert verified["crash_color"] == "#6c78a0"


@pytest.mark.parametrize(
    ("path", "status"),
    [
        ("/api/datasets/invalid/years/2021", 422),
        (f"/api/datasets/{SNAPSHOT}/years/1800", 422),
        (f"/api/datasets/{SNAPSHOT}/years/2021", 404),
    ],
)
def test_year_endpoint_rejects_bad_input(path, status):
    assert client(FakeReader()).get(path).status_code == status


def test_database_failure_is_a_generic_503():
    response = client(FakeReader(error=SQLAlchemyError("secret detail"))).get("/api/dataset")
    assert response.status_code == 503
    assert "secret" not in response.text
