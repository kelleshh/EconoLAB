from econolab.domain.regression import Sample
from econolab.domain.simulation import collinearity, heteroskedasticity


def _dataset(
    sample: Sample, dataset_id: str, title: str, description: str, y: str, labels: dict
) -> dict:
    columns = [*sample.names, y]
    return {
        "id": dataset_id,
        "title": title,
        "description": description,
        "columns": columns,
        "labels": labels,
        "x": sample.names,
        "y": y,
        "numeric_columns": columns,
        "rows": [
            xs.tolist() + [float(observed)]
            for xs, observed in zip(sample.x, sample.y, strict=True)
        ],
    }


def simulate_collinearity(rho: float) -> dict:
    return _dataset(
        collinearity(rho),
        "collinearity",
        "Корреляция ресурсов",
        "Синтетическая выборка из 100 наблюдений. При изменении ρ исходные случайные числа сохраняются.",
        "output",
        {"labor": "Труд", "capital": "Капитал", "output": "Выпуск"},
    )


def simulate_heteroskedasticity(a: float) -> dict:
    return _dataset(
        heteroskedasticity(a),
        "heteroskedasticity",
        "Дисперсия ошибки",
        "Синтетическая выборка из 150 наблюдений. Параметр a меняет разброс Y при заданном X.",
        "y",
        {"x": "Фактор X", "y": "Отклик Y"},
    )
