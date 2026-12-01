"""Tabular input and selection of the observations used by a model."""

from collections.abc import Sequence
from dataclasses import dataclass
from math import isfinite

from econolab.domain.regression import RegressionError, Sample


MAX_ROWS = 10_000
MAX_COLUMNS = 128
MAX_PREDICTORS = 10
Cell = float | str | None


def validate_header(columns: Sequence[str]) -> None:
    if not 2 <= len(columns) <= MAX_COLUMNS:
        raise RegressionError(
            f"Таблица должна содержать от 2 до {MAX_COLUMNS} столбцов."
        )
    if any(not name.strip() or len(name) > 120 for name in columns):
        raise RegressionError("Дайте каждому столбцу название длиной до 120 символов.")
    if len(set(columns)) != len(columns):
        raise RegressionError(
            "Названия столбцов повторяются. Задайте уникальные названия."
        )


@dataclass(frozen=True)
class Table:
    columns: Sequence[str]
    rows: Sequence[Sequence[Cell]]

    def __post_init__(self):
        validate_header(self.columns)
        if not 1 <= len(self.rows) <= MAX_ROWS:
            raise RegressionError(
                f"Таблица должна содержать от 1 до {MAX_ROWS} строк данных."
            )
        for number, row in enumerate(self.rows, start=1):
            if len(row) != len(self.columns):
                raise RegressionError(
                    f"В строке данных {number} число полей отличается от заголовка."
                )

    def numeric_columns(self) -> list[str]:
        numeric = []
        for i, name in enumerate(self.columns):
            observed = (row[i] for row in self.rows if row[i] is not None)
            first = next(observed, None)
            if isinstance(first, (float, int)) and all(
                isinstance(cell, (float, int)) for cell in observed
            ):
                numeric.append(name)
        return numeric


@dataclass(frozen=True)
class Selection:
    sample: Sample
    row_indices: list[int]
    dropped: int


def select_sample(
    table: Table, y: str, x: Sequence[str], drop_missing: bool
) -> Selection:
    if not 1 <= len(x) <= MAX_PREDICTORS:
        raise RegressionError(
            f"Выберите от 1 до {MAX_PREDICTORS} объясняющих переменных."
        )
    names = [y, *x]
    if len(set(names)) != len(names):
        raise RegressionError("Для Y и каждого X выберите разные столбцы.")
    if any(name not in table.columns for name in names):
        raise RegressionError("Выбранный столбец отсутствует в таблице.")
    indices = [table.columns.index(name) for name in names]
    row_indices, regressors, responses = [], [], []
    for i, row in enumerate(table.rows):
        values = []
        for name, column in zip(names, indices, strict=True):
            value = row[column]
            if value is None or value == "":
                values.append(None)
            elif isinstance(value, (float, int)) and isfinite(value):
                values.append(value)
            else:
                raise RegressionError(
                    f"Столбец «{name}», строка данных {i + 1}: требуется конечное число."
                )
        if None not in values:
            row_indices.append(i)
            responses.append(values[0])
            regressors.append(values[1:])
    dropped = len(table.rows) - len(row_indices)
    if dropped and not drop_missing:
        raise RegressionError(
            f"Строк с пропусками в выбранных столбцах: {dropped}. "
            "Заполните значения или включите исключение неполных строк."
        )
    if not responses:
        raise RegressionError("После исключения строк с пропусками выборка пуста.")
    return Selection(
        Sample(x=regressors, y=responses, names=tuple(x)), row_indices, dropped
    )
