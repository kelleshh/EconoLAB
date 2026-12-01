"""Functional forms for cross-sectional OLS. Graphs use the fitted design map."""

from dataclasses import dataclass

import numpy as np

from .regression import RegressionError, Sample


@dataclass(frozen=True)
class Specification:
    id: str
    title: str
    formula: str
    interpretation: str
    requirements: str
    min_x: int = 1
    max_x: int = 1


MODELS = {
    s.id: s
    for s in (
        Specification(
            "linear",
            "Линейная",
            "Y = β₀ + ΣβⱼXⱼ + u",
            "Рост Xⱼ на единицу меняет прогноз Y на βⱼ при фиксированных остальных факторах.",
            "От 1 до 10 факторов.",
            max_x=10,
        ),
        Specification(
            "level_log",
            "Линейно-логарифмическая",
            "Y = β₀ + Σβⱼ ln(Xⱼ) + u",
            "При росте Xⱼ на 1% прогноз Y меняется на βⱼ·ln(1,01) единицы, при прочих равных.",
            "Все X строго положительны.",
            max_x=10,
        ),
        Specification(
            "log_level",
            "Логарифмически-линейная",
            "ln(Y) = β₀ + ΣβⱼXⱼ + u",
            "При росте Xⱼ на единицу прогноз ln(Y) меняется на βⱼ. Геометрическое среднее Y меняется на 100·(exp(βⱼ) − 1)% при прочих равных.",
            "Y строго положителен. Остатки, R² и интервалы коэффициентов относятся к модели ln(Y).",
            max_x=10,
        ),
        Specification(
            "log_log",
            "Двойная логарифмическая",
            "ln(Y) = β₀ + Σβⱼ ln(Xⱼ) + u",
            "βⱼ — эластичность условного геометрического среднего Y по Xⱼ. Рост Xⱼ на 1% даёт изменение на 100·(1,01^βⱼ − 1)% при прочих равных.",
            "Y и все X строго положительны. Остатки и R² используют шкалу ln(Y).",
            max_x=10,
        ),
        Specification(
            "quadratic",
            "Квадратичная",
            "Y = β₀ + β₁X + β₂X² + u",
            "Локальный наклон равен β₁ + 2β₂X. Поворот кривой содержательно интерпретируют в пределах наблюдавшихся X.",
            "Один фактор с тремя или более различными значениями.",
        ),
        Specification(
            "cubic",
            "Кубическая",
            "Y = β₀ + β₁X + β₂X² + β₃X³ + u",
            "Локальный наклон равен β₁ + 2β₂X + 3β₃X². Его величина и знак зависят от X.",
            "Один фактор с четырьмя или более различными значениями.",
        ),
        Specification(
            "reciprocal",
            "Обратная зависимость",
            "Y = β₀ + β₁ / X + u",
            "Локальный наклон равен −β₁/X². По мере роста X прогноз приближается к β₀.",
            "Один строго положительный фактор.",
        ),
        Specification(
            "spline",
            "Линейная с изломом",
            "Y = β₀ + β₁X + β₂ max(0, X − c) + u",
            "До узла c наклон равен β₁, после него — β₁ + β₂. В узле обе части прямой соединяются.",
            "Один фактор. Узел c — медиана X в текущей выборке. Нужны наблюдения с обеих сторон узла.",
        ),
        Specification(
            "interaction",
            "Со взаимодействием",
            "Y = β₀ + β₁X₁ + β₂X₂ + β₃X₁X₂ + u",
            "При фиксированном X₂ рост X₁ на единицу меняет прогноз на β₁ + β₃X₂. Для индикатора X₂ коэффициент β₃ задаёт разницу наклонов групп.",
            "Два фактора с раздельно оцениваемыми главными эффектами и взаимодействием.",
            2,
            2,
        ),
        Specification(
            "quadratic_surface",
            "Квадратичная поверхность",
            "Y = β₀ + β₁X₁ + β₂X₂ + β₃X₁² + β₄X₁X₂ + β₅X₂² + u",
            "Наклон по X₁ равен β₁ + 2β₃X₁ + β₄X₂. Кривизна и взаимодействие позволяют наклону меняться по двум направлениям.",
            "Два фактора и не менее семи наблюдений. Все шесть столбцов матрицы должны быть линейно независимы.",
            2,
            2,
        ),
        Specification(
            "lpm",
            "Линейная модель вероятности",
            "P(Y = 1 | X) = β₀ + ΣβⱼXⱼ",
            "При росте Xⱼ на единицу прогноз вероятности меняется на 100βⱼ процентных пунктов. Линейный прогноз может выходить за пределы [0, 1].",
            "Y принимает значения 0 и 1. Для вывода используются устойчивые стандартные ошибки HC3.",
            max_x=10,
        ),
    )
}


@dataclass(frozen=True)
class Design:
    """The knot, transformations and coefficient order are shared by fit and prediction."""

    form: str
    names: tuple[str, ...]
    knot: float | None = None

    @classmethod
    def for_sample(cls, form: str, sample: Sample):
        model = MODELS.get(form)
        if model is None:
            raise RegressionError("Неизвестная форма регрессии.")
        if not model.min_x <= len(sample.names) <= model.max_x:
            raise RegressionError(f"Проверьте число факторов. {model.requirements}")
        knot = None
        if form == "spline":
            x = np.sort(sample.x[:, 0])
            left, right = x[(len(x) - 1) // 2], x[len(x) // 2]
            knot = float(left if left == right else left / 2 + right / 2)
        return cls(form, sample.names, knot)

    @property
    def logs_response(self):
        return self.form in ("log_level", "log_log")

    def features(self, x):
        """Transform predictor values and return columns in estimation order."""
        with np.errstate(over="raise", divide="raise", invalid="raise"):
            if self.form in ("log_log", "level_log"):
                if (x <= 0).any():
                    raise RegressionError(
                        "Для логарифма все выбранные X должны быть строго положительными."
                    )
                return np.log(x), tuple(f"ln({name})" for name in self.names)
            a = x[:, 0]
            name = self.names[0]
            match self.form:
                case "quadratic":
                    return np.column_stack((a, a**2)), (name, f"{name}²")
                case "cubic":
                    return np.column_stack((a, a**2, a**3)), (
                        name,
                        f"{name}²",
                        f"{name}³",
                    )
                case "reciprocal":
                    if (a <= 0).any():
                        raise RegressionError(
                            "Для обратной зависимости выберите строго положительный X."
                        )
                    return (1 / a)[:, None], (f"1/({name})",)
                case "spline":
                    return np.column_stack((a, np.maximum(0, a - self.knot))), (
                        name,
                        f"max(0, {name} − c)",
                    )
                case "interaction" | "quadratic_surface":
                    b = x[:, 1]
                    other = self.names[1]
                    product = f"{name} × {other}"
                    if self.form == "interaction":
                        return np.column_stack((a, b, a * b)), (*self.names, product)
                    return np.column_stack((a, b, a**2, a * b, b**2)), (
                        *self.names,
                        f"{name}²",
                        product,
                        f"{other}²",
                    )
                case _:
                    return x, self.names

    def transform(self, sample):
        if self.form == "lpm" and not np.isin(sample.y, [0, 1]).all():
            raise RegressionError(
                "Для линейной модели вероятности Y должен состоять из нулей и единиц."
            )
        if self.logs_response and (sample.y <= 0).any():
            raise RegressionError(
                "Для логарифма Y каждое значение зависимой переменной должно быть строго положительным."
            )
        if self.form in ("linear", "lpm"):
            return sample
        try:
            x, names = self.features(sample.x)
            if len(set(names)) != len(names):
                # A CSV header may literally equal the display name of a generated term.
                distinct = []
                for term in names:
                    while term in distinct:
                        term += " [вычислено]"
                    distinct.append(term)
                names = tuple(distinct)
            return Sample(
                x, np.log(sample.y) if self.logs_response else sample.y, names
            )
        except FloatingPointError as exc:
            raise RegressionError(
                "Преобразование слишком велико. Измените единицы измерения факторов."
            ) from exc

    @staticmethod
    def _axis(values, size):
        # A convex combination also works for a range spanning -1e308 to +1e308.
        fraction = np.linspace(0, 1, size)
        return (1 - fraction) * values.min() + fraction * values.max()

    def geometry(self, sample, coefficients):
        geometry = {"curve": None, "surface": None}
        if len(self.names) > 2:
            return geometry
        coefficients = np.asarray(coefficients)

        def predict(x):
            with np.errstate(over="raise", invalid="raise", divide="raise"):
                matrix, _ = self.features(x)
                return coefficients[0] + matrix @ coefficients[1:]

        # Keep plot grids small, independently of the number of observations.
        a = sample.x[:, 0]
        if len(self.names) == 1:
            axis = self._axis(a, 81)
            if self.knot is not None:
                axis = np.unique(np.append(axis, self.knot))
            geometry["curve"] = {
                "x": axis.tolist(),
                "y": predict(axis[:, None]).tolist(),
            }
        else:
            b = sample.x[:, 1]
            ax = self._axis(a, 21)
            bx = self._axis(b, 21)
            xx, yy = np.meshgrid(ax, bx)
            points = np.column_stack((xx.ravel(), yy.ravel()))
            geometry["surface"] = {
                "x": ax.tolist(),
                "y": bx.tolist(),
                "z": predict(points).reshape(xx.shape).tolist(),
            }
        return geometry
