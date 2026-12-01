"""Statsmodels computations for cross-sectional OLS with an intercept."""

import numpy as np
from statsmodels.regression.linear_model import OLS
from statsmodels.stats.diagnostic import het_breuschpagan

from econolab.domain.regression import RegressionError, Sample

from .model_tests import diagnostic_tests, normal_qq


def _number(value):
    return float(value) if np.isfinite(value) else None


def _coefficient_table(names, fit, inference, scales):
    result = []
    intervals = inference.conf_int(alpha=0.05) if inference is not None else None
    for index, name in enumerate(names):
        row = dict.fromkeys(("se", "t", "p_value", "ci_low", "ci_high"))
        row.update(name=name, estimate=float(fit.params[index] / scales[index]))
        if inference is not None and 0 < inference.bse[index] < np.inf:
            row.update(
                se=float(inference.bse[index] / scales[index]),
                t=_number(inference.tvalues[index]),
                p_value=_number(inference.pvalues[index]),
                ci_low=_number(intervals[index, 0] / scales[index]),
                ci_high=_number(intervals[index, 1] / scales[index]),
            )
        result.append(row)
    return result


def _influence(residuals, leverage, df, p):
    """Case-deletion identities avoid fitting n separate leave-one-out models."""
    one_minus_h = 1 - leverage
    valid = one_minus_h > 16 * np.finfo(float).eps
    with np.errstate(divide="ignore", invalid="ignore"):
        residuals_scaled = residuals / np.max(np.abs(residuals))
        rss = residuals_scaled @ residuals_scaled
        contribution = residuals_scaled**2 / one_minus_h
        cooks = contribution / (rss / df * p) * leverage / one_minus_h
        deleted_rss = rss - contribution
        studentized = residuals_scaled / np.sqrt(
            one_minus_h * deleted_rss / max(df - 1, 1)
        )
    cooks[~valid] = np.nan
    studentized[
        (~valid) | (df <= 1) | (deleted_rss <= rss * 16 * np.finfo(float).eps)
    ] = np.nan
    return list(map(_number, cooks)), list(map(_number, studentized))


def _predictor_diagnostics(x, names):
    centered = x - x.mean(axis=0)
    unit = centered / np.linalg.norm(centered, axis=0)
    # If Z has unit-length columns, diag((Z'Z)^-1) contains the VIFs.
    # SVD avoids squaring the condition number before solving.
    _, singular_values, vt = np.linalg.svd(unit, full_matrices=False)
    vif = ((vt.T / singular_values) ** 2).sum(axis=1)
    return (
        [{"name": name, "value": _number(value)} for name, value in zip(names, vif)],
        np.clip(unit.T @ unit, -1, 1).tolist(),
    )


def _breusch_pagan(residuals, design, exact):
    keys = ("lm", "p_value", "f", "f_p_value")
    if exact:
        return dict.fromkeys(keys)
    scaled = residuals / np.max(np.abs(residuals))
    if np.ptp(scaled**2) <= 32 * np.finfo(float).eps:
        return dict.fromkeys(keys)
    with np.errstate(divide="ignore", invalid="ignore"):
        statistics = het_breuschpagan(scaled, design, robust=True)
    result = dict(zip(keys, map(_number, statistics)))
    # The auxiliary regression has an intercept; n·R² and F are nonnegative.
    for key in ("lm", "f"):
        if result[key] is not None:
            result[key] = max(0.0, result[key])
    return result


class StatsmodelsEstimator:
    def fit(
        self, sample: Sample, covariance: str = "classical", extended: bool = False
    ) -> dict:
        if covariance not in ("classical", "HC3"):
            raise RegressionError("Выберите классические стандартные ошибки или HC3.")
        try:
            with np.errstate(over="raise", invalid="raise", divide="raise"):
                return self._fit(sample, covariance, extended)
        except (FloatingPointError, np.linalg.LinAlgError, OverflowError) as error:
            raise RegressionError(
                "Недостаточная численная точность. Измените масштаб выбранных переменных."
            ) from error

    def _fit(self, sample, covariance, extended):
        # Changing units leaves the intercept and every fitted value invariant.
        # Normalize *before* the rank check: income cubed can dwarf the intercept.
        scales = np.concatenate(([1.0], np.max(np.abs(sample.x), axis=0)))
        design = sample.design / scales
        n, p = design.shape
        df = n - p
        if np.linalg.matrix_rank(design) < p:
            raise RegressionError(
                "Матрица регрессоров не имеет полного численного ранга. "
                "Проверьте единицы измерения и исключите линейно зависимый X."
            )
        fit = OLS(sample.y, design, hasconst=True, missing="raise").fit()
        residuals = fit.resid
        fitted = fit.fittedvalues
        sse = residuals @ residuals
        centered = sample.y - sample.y.mean()
        sst = centered @ centered
        r2 = 1 - sse / sst
        if -32 * np.finfo(float).eps < r2 < 0:
            r2 = 0.0
        if not np.isfinite([sse, sst, r2]).all() or not np.isfinite(fit.params).all():
            raise RegressionError(
                "Измените масштаб выбранных переменных для расчёта МНК."
            )

        # Rows of the hat matrix need only its diagonal, never an n-by-n matrix.
        leverage = np.clip(fit.get_influence().hat_matrix_diag, 0, 1)
        exact = np.linalg.norm(residuals) <= 8 * np.finfo(float).eps * np.linalg.norm(
            sample.y
        )
        singleton = (1 - leverage <= 16 * np.finfo(float).eps).any()
        warnings = []
        if np.linalg.cond(design) > 1 / np.sqrt(np.finfo(float).eps):
            warnings.append(
                "Матрица регрессоров плохо обусловлена. Проверьте масштаб X и связи между регрессорами."
            )
        if df < 10:
            warnings.append(
                f"Остаточных степеней свободы всего {df}. Вывод по тестам требует осторожности."
            )

        inference = fit
        if exact:
            warnings.append(
                "Остатки равны нулю в пределах точности расчёта. Вывод по их дисперсии недоступен."
            )
            inference = None
        elif covariance == "HC3":
            if singleton:
                warnings.append(
                    "Для одного из наблюдений leverage равен единице. Стандартные ошибки HC3 не определены."
                )
                inference = None
            else:
                inference = fit.get_robustcov_results(cov_type="HC3", use_t=True)
        if exact:
            cooks, studentized = [None] * n, [None] * n
        else:
            cooks, studentized = _influence(residuals, leverage, df, p)
        vif, correlation = _predictor_diagnostics(design[:, 1:], sample.names)
        bp = _breusch_pagan(residuals, design, exact)
        extra = (
            {
                "qq": normal_qq(residuals, exact),
                "tests": diagnostic_tests(fit, inference, covariance, exact, bp),
            }
            if extended
            else {}
        )
        return {
            **extra,
            "n": n,
            "p": p,
            "rank": p,
            "df_resid": df,
            "sse": float(sse),
            "r2": float(r2),
            "adjusted_r2": float(1 - (sse / sst) * (n - 1) / df),
            "ser": float(np.sqrt(sse / df)),
            "coefficients": _coefficient_table(
                ("const", *sample.names), fit, inference, scales
            ),
            "fitted": fitted.tolist(),
            "residuals": residuals.tolist(),
            "leverage": leverage.tolist(),
            "cooks_d": cooks,
            "studentized": studentized,
            "vif": vif,
            "correlation": correlation,
            "breusch_pagan": bp,
            "warnings": warnings,
        }
