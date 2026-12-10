import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from backend.crash_contour.entrypoints.demo import demo_snapshot
from backend.crash_contour.entrypoints.http import create_app
from backend.crash_contour.infrastructure.postgres import PostgresDatasets, datasets, engine_for


@pytest.fixture
def repository():
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("TEST_DATABASE_URL must point to a disposable, migrated database")
    engine = engine_for(url)
    with engine.begin() as connection:
        connection.execute(datasets.delete())
    yield PostgresDatasets(engine)
    with engine.begin() as connection:
        connection.execute(datasets.delete())


def test_atomic_publish_api_and_retention(repository):
    demo = demo_snapshot()
    first = replace(demo, id="a" * 64)
    second = replace(demo, id="b" * 64)
    third = replace(demo, id="c" * 64)
    with ThreadPoolExecutor(2) as executor:
        assert sorted(executor.map(repository.publish, [first, first])) == [False, True]
    broken = replace(second, segments=())
    with pytest.raises(IntegrityError):
        repository.publish(broken)
    assert repository.current().id == first.id
    assert repository.publish(second)
    assert repository.rollback()
    assert repository.current().id == first.id
    assert repository.publish(third)
    assert repository.geometry(second.id) is None
    with TestClient(create_app(repository)) as client:
        response = client.get("/api/dataset")
        assert response.json()["id"] == third.id
        assert client.get(f"/api/datasets/{third.id}/segments").json()["features"]
        rows = client.get(f"/api/datasets/{third.id}/years/2021")
        assert rows.status_code == 200
        assert any(row["crash_rate"] is not None for row in rows.json()["statistics"])
        summary = client.get(f"/api/datasets/{third.id}/summary")
        assert summary.status_code == 200
        assert summary.json()["years"] == list(third.years)
        segment = client.get(f"/api/datasets/{third.id}/segments").json()["features"][0]["id"]
        history = client.get(f"/api/datasets/{third.id}/segments/{segment}/history")
        assert history.status_code == 200
        assert [item["year"] for item in history.json()["years"]] == list(third.years)
        missing = client.get(f"/api/datasets/{third.id}/segments/nope/history")
        assert missing.status_code == 404
        assert client.get("/api/datasets/invalid/years/2021").status_code == 422
        assert client.get(f"/api/datasets/{third.id}/years/2000").status_code == 404
