"""Observations of a linear model with one intercept."""

from dataclasses import dataclass

import numpy as np


class RegressionError(ValueError):
    """The sample or specification cannot support the requested calculation."""


def _numeric_array(values):
    try:
        result = np.array(values, dtype=float, copy=True)
    except (TypeError, ValueError, OverflowError) as error:
        raise RegressionError("Выберите столбцы с числовыми значениями.") from error
    if not np.isfinite(result).all():
        raise RegressionError("В выбранных переменных есть пропуск или бесконечность.")
    return result


@dataclass(frozen=True, eq=False)
class Sample:
    x: np.ndarray
    y: np.ndarray
    names: tuple[str, ...]

    def __post_init__(self):
        x = _numeric_array(self.x)
        y = _numeric_array(self.y)
        names = tuple(self.names)
        if y.ndim != 1 or x.ndim != 2 or len(x) != len(y) or x.shape[1] != len(names):
            raise RegressionError("Проверьте число строк и названия регрессоров.")
        if not names or len(set(names)) != len(names):
            raise RegressionError("Выберите один или несколько различных регрессоров.")
        if len(y) <= len(names) + 1:
            raise RegressionError("Для оценки дисперсии нужно больше наблюдений, чем коэффициентов с константой.")
        if np.all(y == y[0]):
            raise RegressionError("Все значения Y одинаковы. Выберите переменную с ненулевой вариацией.")
        for index, name in enumerate(names):
            if np.all(x[:, index] == x[0, index]):
                raise RegressionError(f"У регрессора «{name}» одно значение во всех строках. Исключите его.")
        x.setflags(write=False)
        y.setflags(write=False)
        object.__setattr__(self, "x", x)
        object.__setattr__(self, "y", y)
        object.__setattr__(self, "names", names)

    @property
    def design(self):
        return np.column_stack((np.ones(len(self.y)), self.x))


def manual_metrics(sample: Sample, coefficients) -> dict:
    """Evaluate the student's line or plane on exactly the supplied observations."""
    b = _numeric_array(coefficients)
    if b.shape != (len(sample.names) + 1,):
        raise RegressionError("Введите свободный член и по одному коэффициенту для каждого X.")
    try:
        with np.errstate(over="raise", invalid="raise", divide="raise"):
            fitted = sample.design @ b
            residuals = sample.y - fitted
            sse = residuals @ residuals
            centered = sample.y - sample.y.mean()
            r2 = 1 - sse / (centered @ centered)
    except FloatingPointError as error:
        raise RegressionError("Для расчёта измените масштаб переменных или коэффициентов.") from error
    if not np.isfinite([sse, r2]).all():
        raise RegressionError("Для расчёта измените масштаб переменных или коэффициентов.")
    return {"fitted": fitted.tolist(), "residuals": residuals.tolist(), "sse": float(sse), "r2": float(r2)}
