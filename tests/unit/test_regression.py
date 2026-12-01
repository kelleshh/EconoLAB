import json

import numpy as np
import pytest

from econolab.domain.regression import RegressionError, Sample, manual_metrics
from econolab.domain.simulation import collinearity, heteroskedasticity
from econolab.infrastructure.regression import StatsmodelsEstimator


def advertising(extra=None):
    rows = list(zip(range(1, 9), [3, 5, 4, 8, 9, 10, 12, 13]))
    if extra is not None:
        rows.append(extra)
    x, y = np.array(rows).T
    return Sample(x[:, None], y, ["advertising"])


def test_manual_line_and_ols_minimum():
    sample = advertising()
    manual = manual_metrics(sample, [0, 2])
    fit = StatsmodelsEstimator().fit(sample)
    assert manual["sse"] == 24
    assert manual_metrics(sample, [100, 2])["r2"] < 0
    assert [item["estimate"] for item in fit["coefficients"]] == pytest.approx(
        [1.357142857, 1.476190476]
    )
    assert fit["sse"] == pytest.approx(4.476190476)
    assert fit["r2"] == pytest.approx(0.953373, abs=1e-6)
    np.testing.assert_allclose(sample.x.T @ fit["residuals"], 0, atol=1e-10)
    assert sum(fit["residuals"]) == pytest.approx(0, abs=1e-10)


@pytest.mark.parametrize(("point", "slope", "leverage", "cook"), [
    ((4.5, 20), 1.476190, 0.111111, 0.422717),
    ((16, 3), 0.068245, 0.766017, 11.021748),
    ((16, 26), 1.541783, 0.766017, 0.595209),
])
def test_influence_of_one_added_point(point, slope, leverage, cook):
    fit = StatsmodelsEstimator().fit(advertising(point))
    assert fit["coefficients"][1]["estimate"] == pytest.approx(slope, abs=1e-6)
    assert fit["leverage"][-1] == pytest.approx(leverage, abs=1e-6)
    assert fit["cooks_d"][-1] == pytest.approx(cook, abs=1e-6)


def test_plane_and_orthogonal_predictors():
    x = [[labor, capital] for labor in range(1, 4) for capital in range(1, 4)]
    y = [15.2, 17.6, 21.2, 16.6, 20.8, 22.6, 19.2, 21.6, 25.2]
    sample = Sample(x, y, ["labor", "capital"])
    fit = StatsmodelsEstimator().fit(sample)
    assert [b["estimate"] for b in fit["coefficients"]] == pytest.approx([10, 2, 3])
    assert fit["sse"] == pytest.approx(1.44)
    assert [v["value"] for v in fit["vif"]] == pytest.approx([1, 1])
    assert manual_metrics(sample, [10, 2, 3])["fitted"] == pytest.approx(fit["fitted"])


def test_robust_covariance_changes_only_inference():
    sample = heteroskedasticity(1)
    classical = StatsmodelsEstimator().fit(sample)
    robust = StatsmodelsEstimator().fit(sample, "HC3")
    assert classical["fitted"] == robust["fitted"]
    assert classical["sse"] == robust["sse"]
    assert classical["coefficients"][1]["se"] != robust["coefficients"][1]["se"]
    assert robust["breusch_pagan"]["p_value"] < 0.05


def test_shared_shocks_in_simulations():
    low, high = collinearity(0), collinearity(0.95)
    np.testing.assert_array_equal(low.x[:, 0], high.x[:, 0])
    np.testing.assert_allclose(low.y - low.x @ [2, 3], high.y - high.x @ [2, 3])
    assert StatsmodelsEstimator().fit(high)["vif"][0]["value"] > 5
    constant, growing = heteroskedasticity(0), heteroskedasticity(1)
    x = constant.x[:, 0]
    np.testing.assert_allclose((growing.y - 5 - 2*x)/(1+x), constant.y - 5 - 2*x)


@pytest.mark.parametrize("rho", [-1, 1])
def test_identification_fails_at_perfect_correlation(rho):
    with pytest.raises(RegressionError):
        StatsmodelsEstimator().fit(collinearity(rho))


@pytest.mark.parametrize(("x", "y"), [
    ([[1], [1], [1]], [2, 3, 4]),
    ([[1], [2], [3]], [2, 2, 2]),
    ([[1], [2]], [1, 3]),
    ([[0], [1], [2]], [0, np.nan, 2]),
    ([[0], [1], [2]], [0, np.inf, 2]),
    ([[1, 3], [2, 5], [3, 7], [4, 9]], [1, 3, 5, 4]),
])
def test_invalid_samples_raise_actionable_error(x, y):
    with pytest.raises(RegressionError, match=r"[а-яА-Я]"):
        sample = Sample(x, y, ["x", "z"][:len(x[0])])
        StatsmodelsEstimator().fit(sample)


def test_exact_fit_has_no_roundoff_generated_inference():
    sample = Sample([[0], [1], [2], [3]], [1, 3, 5, 7], ["x"])
    report = StatsmodelsEstimator().fit(sample)
    assert report["r2"] == pytest.approx(1)
    assert report["cooks_d"] == [None] * 4
    assert report["breusch_pagan"]["p_value"] is None
    assert report["coefficients"][1]["p_value"] is None
    json.dumps(report, allow_nan=False)


def test_singleton_leverage_preserves_model_but_disables_hc3():
    sample = Sample([[0], [0], [0], [1]], [2, 3, 4, 8], ["group"])
    report = StatsmodelsEstimator().fit(sample, "HC3")
    assert report["leverage"][-1] == pytest.approx(1)
    assert report["cooks_d"][-1] is None
    assert all(b["se"] is None for b in report["coefficients"])
    json.dumps(report, allow_nan=False)
