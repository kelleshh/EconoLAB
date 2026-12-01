from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from econolab.domain.hypotheses import TestName
from econolab.application.ports import Covariance
from econolab.application.tables import (
    MAX_COLUMNS,
    MAX_PREDICTORS,
    MAX_ROWS,
    Cell,
    Table,
)


Name = Annotated[str, Field(min_length=1, max_length=120)]
Row = Annotated[list[Cell], Field(max_length=MAX_COLUMNS)]


class TableRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, strict=True)

    columns: Annotated[list[Name], Field(min_length=1, max_length=MAX_COLUMNS)]
    rows: Annotated[list[Row], Field(min_length=1, max_length=MAX_ROWS)]

    def table(self) -> Table:
        return Table(self.columns, self.rows)


class SelectionRequest(TableRequest):
    y: Name
    x: Annotated[list[Name], Field(min_length=1, max_length=MAX_PREDICTORS)]
    covariance: Covariance = "classical"
    drop_missing: bool = False


class ModelRequest(SelectionRequest):
    specification: Name = "linear"
    extended: bool = False


class ManualRequest(SelectionRequest):
    coefficients: Annotated[
        list[float], Field(min_length=2, max_length=1 + MAX_PREDICTORS)
    ]


class TestRequest(TableRequest):
    test: TestName
    first: Name
    second: Name | None = None
    null_value: float = 0
    drop_missing: bool = False
