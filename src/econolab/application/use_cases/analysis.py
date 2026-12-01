from collections.abc import Sequence
from dataclasses import dataclass

from econolab.application.ports import Covariance, Estimator
from econolab.application.tables import Table, select_sample
from econolab.domain.regression import manual_metrics
from econolab.domain.specifications import Design


@dataclass
class EstimateRegression:
    estimator: Estimator

    def __call__(
        self,
        table: Table,
        y: str,
        x: Sequence[str],
        covariance: Covariance,
        drop_missing: bool,
        specification: str = "linear",
        extended: bool = False,
    ) -> dict:
        selected = select_sample(table, y, x, drop_missing)
        design = Design.for_sample(specification, selected.sample)
        sample = design.transform(selected.sample)
        if specification == "lpm":
            covariance = "HC3"
        fit = self.estimator.fit(sample, covariance, extended)
        if extended:
            coefficients = [term["estimate"] for term in fit["coefficients"]]
            try:
                geometry = design.geometry(selected.sample, coefficients)
            except FloatingPointError:
                # Sparse data can support a fit even if predictions at grid corners overflow.
                geometry = {"curve": None, "surface": None}
                fit["warnings"].append(
                    "На краях сетки прогноз превышает доступную точность. Графики фактических наблюдений и остатков доступны."
                )
            fit.update(
                y_observed=sample.y.tolist(),
                y_label=f"ln({y})" if design.logs_response else y,
                geometry=geometry,
                knot=design.knot,
            )
            if specification == "lpm":
                fit["qq"] = None
                for test in fit["tests"]:
                    if test["id"] == "breusch_pagan":
                        test["note"] += (
                            " Для бинарного Y условная дисперсия равна p(1 − p) и обычно меняется вместе с вероятностью p. Для коэффициентов уже использована HC3."
                        )
                fit["tests"] = [
                    test for test in fit["tests"] if test["id"] != "jarque_bera"
                ]
        return fit | {
            "row_indices": selected.row_indices,
            "dropped": selected.dropped,
            "covariance": covariance,
            "specification": specification,
        }


def evaluate_manual(
    table: Table,
    y: str,
    x: Sequence[str],
    coefficients: Sequence[float],
    drop_missing: bool,
) -> dict:
    selected = select_sample(table, y, x, drop_missing)
    metrics = manual_metrics(selected.sample, coefficients)
    return metrics | {"row_indices": selected.row_indices, "dropped": selected.dropped}
