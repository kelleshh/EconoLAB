"""Tests of the fitted OLS specification. One extra regression suffices for RESET."""

import numpy as np
from scipy.special import ndtri
from scipy.stats import f as f_distribution
from statsmodels.regression.linear_model import OLS
from statsmodels.stats.stattools import jarque_bera


def _result(key, title, hypothesis, dist, statistic, p_value, note):
    if statistic is None or not np.isfinite([statistic, p_value]).all():
        statistic, p_value = None, None
    return dict(
        id=key,
        title=title,
        null_hypothesis=hypothesis,
        distribution=dist,
        statistic=statistic,
        p_value=p_value,
        note=note,
    )


def _reset(fit, covariance, exact):
    """A squared fitted value tests one extra term. Centering preserves its span."""
    unavailable = (None, None)
    if exact or fit.df_resid <= 1:
        return unavailable
    signal = fit.fittedvalues - fit.fittedvalues.mean()
    span = np.max(np.abs(signal))
    if span <= 32 * np.finfo(float).eps * np.max(np.abs(fit.fittedvalues)):
        return unavailable
    design = np.column_stack((fit.model.exog, (signal / span) ** 2))
    if np.linalg.matrix_rank(design) < design.shape[1]:
        return unavailable
    aux = OLS(fit.model.endog, design, hasconst=True).fit()
    if np.linalg.norm(aux.resid) <= 8 * np.finfo(float).eps * np.linalg.norm(
        fit.model.endog
    ):
        return unavailable
    if covariance == "HC3":
        if (1 - aux.get_influence().hat_matrix_diag < 16 * np.finfo(float).eps).any():
            return unavailable
        aux = aux.get_robustcov_results(cov_type="HC3", use_t=True)
    if not np.isfinite(aux.bse[-1]) or aux.bse[-1] <= 0:
        return unavailable
    statistic = aux.tvalues[-1] ** 2
    return float(statistic), float(f_distribution.sf(statistic, 1, aux.df_resid))


def diagnostic_tests(fit, inference, covariance, exact, bp):
    overall, overall_p = None, None
    if inference is not None:
        cov = inference.cov_params()[1:, 1:]
        if covariance == "classical" or (
            np.isfinite(cov).all() and np.linalg.matrix_rank(cov) == cov.shape[0]
        ):
            overall = max(0.0, float(inference.fvalue))
            overall_p = float(inference.f_pvalue)
    reset, reset_p = _reset(fit, covariance, exact)
    jb, jb_p = None, None
    if not exact:
        scaled = fit.resid / np.max(np.abs(fit.resid))
        jb, jb_p, _, _ = jarque_bera(scaled)
    uncertainty = (
        "HC3, приближённое распределение F."
        if covariance == "HC3"
        else "Классический F-вывод при гомоскедастичности и нормальности ошибок."
    )
    return [
        _result(
            "joint_f",
            "Общая значимость регрессии",
            "Все коэффициенты при регрессорах равны нулю.",
            "F",
            overall,
            overall_p,
            uncertainty,
        ),
        _result(
            "breusch_pagan",
            "Бройш — Паган (Кёнкер)",
            "Условная дисперсия ошибок постоянна.",
            "LM, χ²",
            bp["lm"],
            bp["p_value"],
            "Версия Кёнкера. Вспомогательная регрессия использует столбцы матрицы модели.",
        ),
        _result(
            "reset",
            "RESET Рамсея",
            "Коэффициент при добавленном квадрате прогноза равен нулю.",
            "F",
            reset,
            reset_p,
            "Один дополнительный член проверяет форму зависимости. " + uncertainty,
        ),
        _result(
            "jarque_bera",
            "Жарка — Бера",
            "Распределение ошибок нормально.",
            "JB, χ²(2)",
            jb,
            jb_p,
            "Асимптотический тест на основе асимметрии и эксцесса остатков. Нормальность ошибок не входит в условия теоремы Гаусса — Маркова.",
        ),
    ]


def normal_qq(residuals, exact):
    if exact:
        return None
    ordered = np.sort(residuals)
    n = len(ordered)
    positions = np.linspace(0, n - 1, min(160, n), dtype=int)
    q1, q3 = np.quantile(ordered, [0.25, 0.75])
    slope = (q3 - q1) / (2 * ndtri(0.75))
    return {
        "theoretical": ndtri((positions + 0.5) / n).tolist(),
        "observed": ordered[positions].tolist(),
        "slope": float(slope),
        "intercept": float((q1 + q3) / 2),
    }
