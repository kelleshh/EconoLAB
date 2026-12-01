import numpy as np
import pytest

from econolab.application.tables import Table
from econolab.application.use_cases.analysis import EstimateRegression
from econolab.domain.regression import RegressionError
from econolab.infrastructure.regression import StatsmodelsEstimator


def estimate(form, xs, y, extended=True):
    names = ["x", "z"][: xs.shape[1]]
    table = Table([*names, "y"], np.column_stack((xs, y)).tolist())
    return EstimateRegression(StatsmodelsEstimator())(
        table, "y", names, "classical", False, form, extended
    )


@pytest.mark.parametrize(
    "form",
    [
        "linear",
        "level_log",
        "log_level",
        "log_log",
        "quadratic",
        "cubic",
        "reciprocal",
        "spline",
    ],
)
def test_curve_and_observations_use_same_design(form):
    x = np.linspace(1, 5, 31)
    y = 3 + np.sin(x) + x
    report = estimate(form, x[:, None], y)
    target = np.log(y) if form in ("log_level", "log_log") else y
    assert report["y_observed"] == pytest.approx(target)
    assert np.add(report["fitted"], report["residuals"]) == pytest.approx(target)
    curve = report["geometry"]["curve"]
    assert curve["x"][0] == pytest.approx(x[0])
    assert curve["x"][-1] == pytest.approx(x[-1])
    assert np.array(curve["y"])[[0, -1]] == pytest.approx(
        np.array(report["fitted"])[[0, -1]]
    )


@pytest.mark.parametrize("form", ["interaction", "quadratic_surface"])
def test_surface_matches_observations_at_corners(form):
    x, z = np.meshgrid(np.linspace(1, 2, 5), np.linspace(3, 6, 5))
    xs = np.stack([x.ravel(), z.ravel()], axis=1)
    y = 1 + x * z + 0.25 * x**2 - z
    report = estimate(form, xs, y.ravel())
    surface = report["geometry"]["surface"]
    assert surface["z"][0][0] == pytest.approx(report["fitted"][0])
    assert surface["z"][-1][-1] == pytest.approx(report["fitted"][-1])
    assert len(report["coefficients"]) == len(report["vif"]) + 1


def test_lpm_accepts_only_indicators_and_uses_hc3():
    xs = np.arange(12)[:, None]
    result = estimate("lpm", xs, [0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1])
    assert result["covariance"] == "HC3"
    with pytest.raises(RegressionError):
        estimate("lpm", xs, xs[:, 0])


def test_log_does_not_silently_discard_invalid_rows():
    with pytest.raises(RegressionError):
        estimate("level_log", np.arange(-1, 5)[:, None], np.arange(6))


@pytest.mark.parametrize("covariance", ["classical", "HC3"])
def test_diagnostics_match_reference_inference(covariance):
    import statsmodels.api as sm
    from statsmodels.stats.diagnostic import linear_reset
    from statsmodels.stats.stattools import jarque_bera

    from econolab.domain.regression import Sample

    rng = np.random.default_rng(20)
    x = rng.normal(size=(100, 2))
    y = 2 + x[:, 0] + 0.5 * x[:, 1] ** 2 + rng.normal(size=len(x))
    fit = sm.OLS(y, sm.add_constant(x)).fit()
    cov_type = "nonrobust" if covariance == "classical" else "HC3"
    ref = (
        fit
        if covariance == "classical"
        else fit.get_robustcov_results(cov_type="HC3", use_t=True)
    )
    reset = linear_reset(fit, power=2, use_f=True, cov_type=cov_type)
    report = StatsmodelsEstimator().fit(
        Sample(x, y, ("x", "z")), covariance, extended=True
    )
    tests = {test["id"]: test for test in report["tests"]}
    assert tests["joint_f"]["statistic"] == pytest.approx(ref.fvalue)
    assert tests["reset"]["statistic"] == pytest.approx(float(reset.fvalue))
    assert tests["reset"]["p_value"] == pytest.approx(float(reset.pvalue))
    assert tests["jarque_bera"]["p_value"] == pytest.approx(jarque_bera(fit.resid)[1])


def test_cubic_incomes_keep_inference_in_original_currency_units():
    x = np.linspace(18000, 90000, 28)
    z = x / 1000
    y = 10 + 3 * z + z**3 / 20 + np.sin(z)
    big = estimate("cubic", x[:, None], y)
    small = estimate("cubic", z[:, None], y)
    assert big["fitted"] == pytest.approx(small["fitted"])
    for power, (b, s) in enumerate(zip(big["coefficients"], small["coefficients"])):
        for key in ["estimate", "se", "ci_low", "ci_high"]:
            assert b[key] * 1000**power == pytest.approx(s[key])
        assert b["t"] == pytest.approx(s["t"])
