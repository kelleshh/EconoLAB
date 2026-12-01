from collections.abc import Sequence
from dataclasses import dataclass

from econolab.application.ports import Covariance, Estimator
from econolab.application.tables import Table, select_sample
from econolab.domain.regression import manual_metrics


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
    ) -> dict:
        selected = select_sample(table, y, x, drop_missing)
        fit = self.estimator.fit(selected.sample, covariance)
        return fit | {
            "row_indices": selected.row_indices,
            "dropped": selected.dropped,
            "covariance": covariance,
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
