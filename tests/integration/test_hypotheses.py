import numpy as np
import pytest
from fastapi.testclient import TestClient
from scipy import stats

from econolab.main import create_app


@pytest.fixture
def client():
    with TestClient(create_app()) as session:
        yield session


def test_one_column_csv_supports_hypothesis_without_regression(client):
    imported = client.post("/api/csv", content="выручка\n1\n5\n3\n2\n".encode()).json()
    payload = {
        "columns": imported["columns"],
        "rows": imported["rows"],
        "test": "one_sample_t",
        "first": "выручка",
        "null_value": 2,
    }
    report = client.post("/api/tests", json=payload).json()
    ref = stats.ttest_1samp([1, 5, 3, 2], 2)
    assert report["statistic"] == pytest.approx(ref.statistic)
    assert report["p_value"] == pytest.approx(ref.pvalue)
    assert report["df"] == 3 and report["n_second"] is None


@pytest.mark.parametrize("method", ["paired_t", "welch_t", "pearson"])
def test_pairing_and_welch_missing_value_semantics(client, method):
    a = np.array([9.0, 4, 6, 7, 11, 12])
    b = np.array([7.0, 3, 9, 4, 10, 1])
    rows = np.column_stack((a, b)).tolist()
    rows[2][1], rows[4][0] = None, None
    null = 0 if method == "pearson" else 0.5
    body = dict(
        columns=["a", "b"],
        rows=rows,
        test=method,
        first="a",
        second="b",
        null_value=null,
    )
    assert client.post("/api/tests", json=body).status_code == 422
    result = client.post("/api/tests", json=body | {"drop_missing": True}).json()
    if method == "welch_t":
        ref = stats.ttest_ind(np.delete(a, 4) - null, np.delete(b, 2), equal_var=False)
        assert result["n_first"] == result["n_second"] == 5
    else:
        keep = [0, 1, 3, 5]
        ref = (
            stats.ttest_1samp(a[keep] - b[keep], null)
            if method == "paired_t"
            else stats.pearsonr(a[keep], b[keep])
        )
        assert result["n_first"] == result["n_second"] == 4
        assert result["dropped_first"] == result["dropped_second"] == 2
    assert result["statistic"] == pytest.approx(ref.statistic)
    assert result["p_value"] == pytest.approx(ref.pvalue)


def test_extended_diagnostics_and_curve_have_documented_response_scale(client):
    models = client.get("/api/models").json()
    assert "log_log" in {model["id"] for model in models}
    ds = client.get("/api/datasets/engel").json()
    spec = {key: ds[key] for key in ("columns", "rows", "x", "y")}
    report = client.post(
        "/api/regression", json=spec | {"specification": "log_log", "extended": True}
    ).json()
    assert report["y_label"] == "ln(foodexp)"
    assert report["coefficients"][1]["name"] == "ln(income)"
    assert all(t["p_value"] is None or 0 <= t["p_value"] <= 1 for t in report["tests"])
    assert 2 <= len(report["qq"]["observed"]) <= 161


def test_zero_variance_and_unknown_specification_return_explanations(client):
    body = dict(columns=["x"], rows=[[0.1]] * 50, first="x", test="one_sample_t")
    assert client.post("/api/tests", json=body).status_code == 422
    model = dict(
        columns=["x", "y"],
        rows=[[1, 2], [2, 5], [3, 3]],
        x=["x"],
        y="y",
        specification="unknown",
    )
    assert client.post("/api/regression", json=model).status_code == 422


def test_categorical_independence_matches_cell_counts_and_preserves_pairs(client):
    rows = (
        [["А", "да"]] * 8 + [["А", "нет"]] * 2 + [["Б", "да"]] * 3 + [["Б", "нет"]] * 17
    )
    payload = dict(
        columns=["группа", "ответ"],
        rows=rows + [[None, "да"]],
        test="chi_square",
        first="группа",
        second="ответ",
        drop_missing=True,
    )
    result = client.post("/api/tests", json=payload).json()
    counts = [[8, 2], [3, 17]]
    ref = stats.chi2_contingency(counts, correction=False)
    assert result["contingency"]["observed"] == counts
    assert result["contingency"]["expected"] == pytest.approx(
        np.asarray(ref.expected_freq)
    )
    assert result["statistic"] == pytest.approx(ref.statistic)
    assert result["p_value"] == pytest.approx(ref.pvalue)
    assert result["estimate"] == pytest.approx(np.sqrt(ref.statistic / 30))
    assert result["df"] == 1
    assert result["contingency"]["sparse"] is True
    assert result["dropped_first"] == result["dropped_second"] == 1


def test_categorical_test_rejects_continuous_column_with_many_levels(client):
    result = client.post(
        "/api/tests",
        json={
            "columns": ["группа", "код"],
            "rows": [["А" if i % 2 else "Б", i] for i in range(24)],
            "first": "группа",
            "second": "код",
            "test": "chi_square",
        },
    )
    assert result.status_code == 422
    assert "20" in result.json()["detail"]
