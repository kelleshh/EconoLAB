from dataclasses import dataclass
from typing import Literal, Protocol

from econolab.application.tables import Table
from econolab.domain.regression import Sample


Covariance = Literal["classical", "HC3"]


@dataclass(frozen=True)
class DatasetInfo:
    id: str
    title: str
    description: str
    columns: tuple[str, ...]
    labels: dict[str, str]
    y: str
    x: tuple[str, ...]
    collection: str
    observations: int
    question: str
    example_model: str
    units: dict[str, str]
    source: str
    source_url: str
    license: str


class UnknownDataset(LookupError):
    """The local catalog has no dataset with this identifier."""


class DatasetCatalog(Protocol):
    def list(self) -> tuple[DatasetInfo, ...]: ...
    def read(self, dataset_id: str) -> tuple[DatasetInfo, Table]: ...


class CsvReader(Protocol):
    def read(self, raw: bytes, delimiter: str, decimal: str) -> Table: ...


class Estimator(Protocol):
    def fit(self, sample: Sample, covariance: Covariance, extended: bool = False) -> dict: ...
