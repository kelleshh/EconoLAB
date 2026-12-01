"""Controlled experiments with fixed draws for every slider position."""

import numpy as np

from .regression import RegressionError, Sample


def _draws():
    rng = np.random.default_rng(42)
    draws = rng.normal(size=(3, 100))
    draws.setflags(write=False)
    return draws


_CORRELATION_DRAWS = _draws()
_HETEROSKEDASTIC_NOISE = np.random.default_rng(42).normal(size=150)
_HETEROSKEDASTIC_NOISE.setflags(write=False)


def collinearity(rho: float) -> Sample:
    if not -1 <= rho <= 1:
        raise RegressionError("Задайте корреляцию от −1 до 1.")
    x1, z, noise = _CORRELATION_DRAWS
    x2 = rho * x1 + np.sqrt(1 - rho**2) * z
    return Sample(np.column_stack((x1, x2)), 10 + 2*x1 + 3*x2 + noise, ("labor", "capital"))


def heteroskedasticity(a: float) -> Sample:
    if not 0 <= a <= 1:
        raise RegressionError("Задайте интенсивность гетероскедастичности от 0 до 1.")
    x = np.linspace(0, 10, num=len(_HETEROSKEDASTIC_NOISE))
    y = 5 + 2*x + (1 + a*x) * _HETEROSKEDASTIC_NOISE
    return Sample(x[:, None], y, ("x",))
