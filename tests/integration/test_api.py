import math

import pytest
from fastapi.testclient import TestClient

from econolab.main import create_app


@pytest.fixture
def client():
    with TestClient(create_app()) as session:
        yield session


def spec(dataset, **changes):
    return {key: dataset[key] for key in ("columns", "rows", "x", "y")} | changes


def test_coursework_and_manual_fit_share_observations(client):
    dataset = client.get("/api/datasets/advertising").json()
    model = client.post("/api/regression", json=spec(dataset)).json()
    hand = client.post("/api/manual", json=spec(dataset, coefficients=[0, 2])).json()
    assert hand["sse"] == 24
    assert model["sse"] == pytest.approx(4.476190, abs=1e-6)
    assert hand["row_indices"] == model["row_indices"] == list(range(8))


def test_import_and_explicit_missing_row_policy(client):
    raw = "\ufeffцена;объём;группа\n1,5;2;А\n2,5;3;Б\n;5;В\n3,5;3;Г\n".encode()
    imported = client.post(
        "/api/csv?delimiter=semicolon&decimal=comma", content=raw
    ).json()
    assert imported["numeric_columns"] == ["цена", "объём"]
    assert imported["rows"][0] == [1.5, 2, "А"]
    model = {
        "columns": imported["columns"],
        "rows": imported["rows"],
        "x": ["цена"],
        "y": "объём",
    }
    assert client.post("/api/regression", json=model).status_code == 422
    result = client.post("/api/regression", json=model | {"drop_missing": True}).json()
    assert result["row_indices"] == [0, 1, 3]
    assert result["dropped"] == 1


@pytest.mark.parametrize(
    "content", [b"", b"a,a\n1,2", b"a,b\n1,2,3", b'a,b\n"bad', b"a,b\xff\n1,2"]
)
def test_invalid_csv_returns_message(client, content):
    response = client.post("/api/csv", content=content)
    assert response.status_code == 422
    assert isinstance(response.json()["detail"], str)


def test_invalid_header_size_and_simulation_boundaries(client):
    assert client.get("/api/datasets/nonexistent").status_code == 404
    assert (
        client.post("/api/csv", content=b"x" * (5 * 1024 * 1024 + 1)).status_code == 413
    )
    assert client.get("/api/simulations/heteroskedasticity?a=-1").status_code == 422
    data = client.get("/api/simulations/collinearity?rho=1").json()
    assert client.post("/api/regression", json=spec(data)).status_code == 422


def test_real_dataset_and_robust_inference(client):
    datasets = client.get("/api/datasets").json()
    assert {"advertising", "production", "engel"} <= {d["id"] for d in datasets}
    data = client.get("/api/datasets/engel").json()
    assert len(data["rows"]) == 235
    classic = client.post("/api/regression", json=spec(data)).json()
    robust = client.post("/api/regression", json=spec(data, covariance="HC3")).json()
    assert robust["fitted"] == classic["fitted"]
    assert not math.isclose(
        robust["coefficients"][1]["se"], classic["coefficients"][1]["se"]
    )
