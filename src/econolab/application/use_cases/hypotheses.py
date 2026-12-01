import numpy as np

from econolab.application.tables import Table
from econolab.domain.hypotheses import TestName, independence_test, test_values
from econolab.domain.regression import RegressionError


def test_columns(
    table: Table,
    test: TestName,
    first: str,
    second: str | None,
    null_value: float,
    drop_missing: bool,
) -> dict:
    if test == "chi_square":
        if null_value != 0:
            raise RegressionError("Для χ² проверяется независимость категорий.")
        return _test_categories(table, first, second, drop_missing)
    a = table.numeric_column(first)
    b = None
    if test != "one_sample_t":
        if second is None or second == first:
            raise RegressionError("Выберите два разных числовых столбца.")
        b = table.numeric_column(second)
    keep_a = ~np.isnan(a)
    keep_b = ~np.isnan(b) if b is not None else None
    if test in ("paired_t", "pearson"):
        keep_a = keep_b = keep_a & keep_b
    dropped_a = len(a) - int(keep_a.sum())
    dropped_b = len(b) - int(keep_b.sum()) if b is not None else None
    if (dropped_a or dropped_b) and not drop_missing:
        raise RegressionError(
            "В выборке есть пропуски. Заполните их или включите исключение пропусков."
        )
    a = a[keep_a]
    b = b[keep_b] if b is not None else None
    report = test_values(test, a, b, null_value)
    return report | {
        "n_first": len(a),
        "n_second": len(b) if b is not None else None,
        "dropped_first": dropped_a,
        "dropped_second": dropped_b,
    }


def _test_categories(table, first, second, drop_missing):
    if first == second or first not in table.columns or second not in table.columns:
        raise RegressionError("Выберите два разных столбца с категориями.")
    ia, ib = table.columns.index(first), table.columns.index(second)
    row_levels, col_levels = {}, {}
    # At most 20 × 20 cells regardless of the size of the uploaded table.
    counts = np.zeros((20, 20), dtype=int)
    dropped = 0
    for row in table.rows:
        a, b = row[ia], row[ib]
        if a in (None, "") or b in (None, ""):
            if not drop_missing:
                raise RegressionError(
                    "В паре категорий есть пропуск. Заполните его или разрешите исключение неполных пар."
                )
            dropped += 1
            continue
        i = row_levels.setdefault(str(a), len(row_levels))
        j = col_levels.setdefault(str(b), len(col_levels))
        if i >= 20 or j >= 20:
            raise RegressionError(
                "Для таблицы сопряжённости подходят столбцы, содержащие до 20 категорий каждый."
            )
        counts[i, j] += 1
    if min(len(row_levels), len(col_levels)) < 2:
        raise RegressionError(
            "Для χ² требуется минимум две наблюдаемые категории в каждом столбце полных пар."
        )
    n = len(table.rows) - dropped
    report = independence_test(
        counts[: len(row_levels), : len(col_levels)], list(row_levels), list(col_levels)
    )
    return report | {
        "n_first": n,
        "n_second": n,
        "dropped_first": dropped,
        "dropped_second": dropped,
    }
