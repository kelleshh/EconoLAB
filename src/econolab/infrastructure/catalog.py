from importlib.resources import files

from econolab.application.ports import CsvReader, DatasetInfo, UnknownDataset
from econolab.application.tables import Table


DATASETS = (
    DatasetInfo(
        "advertising",
        "Реклама и выручка",
        "Синтетическая выборка восьми предприятий. Денежные показатели в условных единицах.",
        ("advertising", "revenue"),
        {"advertising": "Расходы на рекламу", "revenue": "Выручка"},
        "revenue",
        ("advertising",),
    ),
    DatasetInfo(
        "production",
        "Труд, капитал и выпуск",
        "Синтетические индексы ресурсов и выпуск предприятия в условных единицах.",
        ("labor", "capital", "output"),
        {"labor": "Труд", "capital": "Капитал", "output": "Выпуск"},
        "output",
        ("labor", "capital"),
    ),
    DatasetInfo(
        "engel",
        "Доход и расходы на питание",
        "Бельгия, 1857 год. Годовой доход и расходы на питание 235 семей рабочих, в бельгийских франках. Данные Энгеля.",
        ("income", "foodexp"),
        {"income": "Доход семьи", "foodexp": "Расходы на питание"},
        "foodexp",
        ("income",),
    ),
)


class BundledCatalog:
    def __init__(self, reader: CsvReader):
        self.reader = reader

    def list(self) -> tuple[DatasetInfo, ...]:
        return DATASETS

    def read(self, dataset_id: str) -> tuple[DatasetInfo, Table]:
        info = next((item for item in DATASETS if item.id == dataset_id), None)
        if info is None:
            raise UnknownDataset("Набор данных не найден.")
        data = (
            files("econolab.infrastructure")
            .joinpath("data", info.id + ".csv")
            .read_bytes()
        )
        table = self.reader.read(data, ",", ".")
        if tuple(table.columns) != info.columns:
            raise RuntimeError(
                f"Заголовок набора {info.id} расходится со словарём переменных."
            )
        return info, table
