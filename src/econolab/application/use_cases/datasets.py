from dataclasses import asdict, dataclass

from econolab.application.ports import CsvReader, DatasetCatalog


@dataclass
class BrowseDatasets:
    catalog: DatasetCatalog

    def list(self) -> list[dict]:
        return [asdict(dataset) for dataset in self.catalog.list()]

    def read(self, dataset_id: str) -> dict:
        info, table = self.catalog.read(dataset_id)
        return asdict(info) | {
            "rows": table.rows,
            "numeric_columns": table.numeric_columns(),
        }


@dataclass
class ImportCsv:
    reader: CsvReader

    def __call__(self, raw: bytes, delimiter: str, decimal: str) -> dict:
        table = self.reader.read(raw, delimiter, decimal)
        return {
            "columns": table.columns,
            "rows": table.rows,
            "numeric_columns": table.numeric_columns(),
        }
