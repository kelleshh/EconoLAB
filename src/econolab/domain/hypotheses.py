"""Two-sided inference for independent observations and paired measurements."""

from typing import Literal

import numpy as np
from scipy import stats

from .regression import RegressionError


TestName = Literal["one_sample_t", "paired_t", "welch_t", "pearson", "chi_square"]


def _test_means(method, first, second, hypothesized):
    if method == "one_sample_t":
        estimate = first.mean()
        se = first.std(ddof=1) / np.sqrt(first.size) if np.ptp(first) else 0.0
        df = first.size - 1
        label = "Среднее"
        title = "Одновыборочный t-тест"
        note = "Для точного t-вывода нужны независимые наблюдения из нормальной совокупности."
    elif method == "paired_t":
        differences = first - second
        estimate = differences.mean()
        se = (
            differences.std(ddof=1) / np.sqrt(first.size)
            if np.ptp(differences)
            else 0.0
        )
        df = first.size - 1
        label = "Средняя разность в парах"
        title = "Парный t-тест"
        note = "Вычитается второй столбец из первого в каждой паре. Для точного t-вывода разности в независимых парах должны иметь нормальное распределение."
    else:
        a = first.var(ddof=1) / first.size if np.ptp(first) else 0.0
        b = second.var(ddof=1) / second.size if np.ptp(second) else 0.0
        if a + b <= 0:
            raise RegressionError(
                "Обе выборочные дисперсии равны нулю. t-статистика не определена."
            )
        se = np.sqrt(a + b)
        weight = a / (a + b)
        df = 1 / (weight**2 / (first.size - 1) + (1 - weight) ** 2 / (second.size - 1))
        estimate = first.mean() - second.mean()
        label = "Разность средних"
        title = "t-тест Уэлча"
        note = "Нужны две независимые группы. Используется приближение Уэлча для степеней свободы. В малых выборках вывод чувствителен к сильной асимметрии."
    if se <= 0:
        raise RegressionError(
            "Стандартная ошибка среднего равна нулю. t-статистика не определена."
        )
    statistic = (estimate - hypothesized) / se
    return dict(
        title=title,
        estimate_label=label,
        estimate=estimate,
        distribution="t",
        statistic=statistic,
        df=df,
        p_value=2 * stats.t.sf(abs(statistic), df),
        note=note,
    )


def test_values(
    method: TestName, first: np.ndarray, second: np.ndarray | None, hypothesized: float
) -> dict:
    if method == "pearson" and len(first) < 3:
        raise RegressionError("Для теста Пирсона нужны три полные пары или больше.")
    if min(len(first), len(second) if second is not None else len(first)) < 2:
        raise RegressionError(
            "Для t-теста требуется хотя бы два наблюдения в каждой выборке."
        )
    try:
        with np.errstate(over="raise", invalid="raise", divide="raise"):
            if method == "pearson":
                if hypothesized != 0:
                    raise RegressionError(
                        "Тест Пирсона в лаборатории проверяет гипотезу ρ = 0."
                    )
                if np.all(first == first[0]) or np.all(second == second[0]):
                    raise RegressionError(
                        "Для теста Пирсона нужны три полные пары или больше и вариация обеих переменных."
                    )
                result = stats.pearsonr(first, second)
                return dict(
                    title="Корреляция Пирсона",
                    estimate_label="Коэффициент корреляции r",
                    estimate=float(result.statistic),
                    statistic=float(result.statistic),
                    df=None,
                    distribution="r",
                    p_value=float(result.pvalue),
                    null_hypothesis="ρ = 0",
                    note="Двусторонний тест нулевой линейной корреляции предполагает независимые пары из двумерного нормального распределения.",
                )
            # A change of units before squaring keeps variance computations in range.
            magnitude = max(
                np.max(abs(first)), np.max(abs(second)) if second is not None else 0
            )
            scale = magnitude if magnitude > 0 else 1.0
            # Use a power of two to preserve exactly representable paired differences.
            _, exponent = np.frexp(scale)
            scale = np.ldexp(1.0, int(exponent) - 1)
            result = _test_means(
                method,
                first / scale,
                second / scale if second is not None else None,
                hypothesized / scale,
            )
            result["estimate"] *= scale
            if not np.isfinite(
                [result["estimate"], result["statistic"], result["p_value"]]
            ).all():
                raise FloatingPointError()
    except FloatingPointError as exc:
        raise RegressionError(
            "Численная точность не позволяет вычислить тест. Измените единицы измерения."
        ) from exc
    value = str(hypothesized).removesuffix(".0").replace(".", ",")
    result["null_hypothesis"] = (
        ("μ" if method == "one_sample_t" else "μ₁ − μ₂") + " = " + value
    )
    return result


def independence_test(observed, row_levels, column_levels):
    # Pearson's original statistic uses observed counts without continuity correction.
    result = stats.chi2_contingency(observed, correction=False)
    expected = result.expected_freq
    small = int((expected < 5).sum())
    minimum = float(expected.min())
    return {
        "title": "Независимость категорий",
        "estimate_label": "V Крамера",
        "estimate": float(
            np.sqrt(result.statistic / (observed.sum() * (min(observed.shape) - 1)))
        ),
        "statistic": float(result.statistic),
        "distribution": "χ² Пирсона",
        "df": int(result.dof),
        "p_value": float(result.pvalue),
        "null_hypothesis": "Две категориальные переменные независимы в генеральной совокупности.",
        "note": "Каждая независимая единица наблюдения учитывается в одной клетке. p-значение получено по асимптотическому правому хвосту χ² без поправки Йейтса. При редких сочетаниях приближение может быть неточным.",
        "contingency": {
            "row_levels": row_levels,
            "column_levels": column_levels,
            "observed": observed.tolist(),
            "expected": expected.tolist(),
            "small_expected": small,
            "min_expected": minimum,
            "sparse": minimum < 1 or small > 0.2 * expected.size,
        },
    }
