from importlib.resources import files

from econolab.application.ports import CsvReader, DatasetInfo, UnknownDataset
from econolab.application.tables import Table


WDI_SOURCE = "World Bank · World Development Indicators, 2019"
WDI_URL = "https://datacatalog.worldbank.org/search/dataset/0037712/world-development-indicators"

DATASETS = (
    DatasetInfo(
        id="advertising",
        title="Реклама и выручка",
        description="Синтетическая выборка восьми предприятий. Расходы и выручка выражены в условных денежных единицах.",
        columns=("advertising", "revenue"),
        labels={"advertising": "Расходы на рекламу", "revenue": "Выручка"},
        y="revenue",
        x=("advertising",),
        collection="Учебные примеры",
        observations=8,
        question="Как выбрать наклон и свободный член, чтобы сумма квадратов остатков была минимальной?",
        example_model="linear",
        units={"advertising": "усл. ден. ед.", "revenue": "усл. ден. ед."},
        source="EconoLAB",
        source_url="",
        license="Учебный пример EconoLAB",
    ),
    DatasetInfo(
        id="production",
        title="Труд, капитал и выпуск",
        description="Синтетические данные девяти предприятий. Труд и капитал заданы индексами, выпуск измерен в условных единицах.",
        columns=("labor", "capital", "output"),
        labels={"labor": "Труд", "capital": "Капитал", "output": "Выпуск"},
        y="output",
        x=("labor", "capital"),
        collection="Учебные примеры",
        observations=9,
        question="На сколько изменится прогноз выпуска при росте индекса труда на единицу, если капитал зафиксирован?",
        example_model="linear",
        units={"labor": "индекс", "capital": "индекс", "output": "усл. ед."},
        source="EconoLAB",
        source_url="",
        license="Учебный пример EconoLAB",
    ),
    DatasetInfo(
        id="engel",
        title="Доход и расходы на питание",
        description="Годовые бюджеты семей рабочих в Бельгии в 1857 году. Одна строка соответствует одной семье.",
        columns=("income", "foodexp"),
        labels={"income": "Доход семьи", "foodexp": "Расходы на питание"},
        y="foodexp",
        x=("income",),
        collection="Statsmodels",
        observations=235,
        question="Какой процентной разнице в расходах на питание соответствует разница доходов в 1%?",
        example_model="log_log",
        units={"income": "бельг. франки в год", "foodexp": "бельг. франки в год"},
        source="Э. Энгель · statsmodels",
        source_url="https://www.statsmodels.org/stable/datasets/generated/engel.html",
        license="Public domain",
    ),
    DatasetInfo(
        id="states",
        title="Образование и бедность в штатах США",
        description="50 штатов США и округ Колумбия. Социальные показатели относятся к 2009 году, урбанизация измерена по переписи 2010 года.",
        columns=("state", "hs_grad", "urban", "poverty", "murder"),
        labels={
            "state": "Штат или округ",
            "hs_grad": "Окончили среднюю школу",
            "urban": "Живут в урбанизированных зонах",
            "poverty": "Ниже черты бедности",
            "murder": "Частота убийств",
        },
        y="poverty",
        x=("hs_grad", "urban"),
        collection="Statsmodels",
        observations=51,
        question="Как связаны образование и бедность на уровне штатов при одинаковой доле городского населения?",
        example_model="linear",
        units={
            "state": "название",
            "hs_grad": "%",
            "urban": "%",
            "poverty": "%",
            "murder": "на 100 тыс. жителей",
        },
        source="Statistical Abstract of the United States · statsmodels",
        source_url="https://www.statsmodels.org/stable/datasets/generated/statecrime.html",
        license="Public domain",
    ),
    DatasetInfo(
        id="housing",
        title="Жильё и расстояние до метро",
        description="Сделки с жильём в районе Синьдянь, Новый Тайбэй, 2012–2013. Цена указана за пин, местную единицу площади около 3,3 м².",
        columns=("metro_km", "age", "stores", "price"),
        labels={
            "metro_km": "Расстояние до метро",
            "age": "Возраст дома",
            "stores": "Магазины в пешей доступности",
            "price": "Цена за пин",
        },
        y="price",
        x=("metro_km", "age"),
        collection="Репозиторий UCI",
        observations=414,
        question="Как меняется форма поверхности цен по мере удаления от метро для домов разного возраста?",
        example_model="quadratic_surface",
        units={
            "metro_km": "км",
            "age": "лет",
            "stores": "магазинов",
            "price": "10 тыс. новых тайваньских долларов за пин",
        },
        source="I.-C. Yeh · Real Estate Valuation",
        source_url="https://doi.org/10.24432/C5J30W",
        license="CC BY 4.0",
    ),
    DatasetInfo(
        id="cars",
        title="Масса и экономичность автомобилей",
        description="Автомобили 1970–1982 модельных годов, испытанные в городском цикле. Чем больше миль проходит автомобиль на галлоне, тем он экономичнее.",
        columns=("name", "weight", "cylinders", "horsepower", "mpg"),
        labels={
            "name": "Автомобиль",
            "weight": "Масса",
            "cylinders": "Цилиндры",
            "horsepower": "Мощность",
            "mpg": "Пробег на галлоне",
        },
        y="mpg",
        x=("weight",),
        collection="Репозиторий UCI",
        observations=398,
        question="Одинаково ли различается пробег на галлоне у лёгких и тяжёлых машин при одной и той же разнице в массе?",
        example_model="reciprocal",
        units={
            "name": "название",
            "weight": "фунты",
            "cylinders": "шт.",
            "horsepower": "л. с.",
            "mpg": "мили на галлон США",
        },
        source="R. Quinlan · Auto MPG",
        source_url="https://doi.org/10.24432/C5859H",
        license="CC BY 4.0",
    ),
    DatasetInfo(
        id="credit",
        title="Исполнение кредитных договоров",
        description="Договоры немецкого банка за 1973–1975 годы. Исследователи специально увеличили долю проблемных кредитов. Оценки относятся к отобранным договорам.",
        columns=("duration", "age", "complied"),
        labels={
            "duration": "Срок кредита",
            "age": "Возраст заёмщика",
            "complied": "Договор исполнен",
        },
        y="complied",
        x=("duration", "age"),
        collection="Репозиторий UCI",
        observations=1000,
        question="На сколько процентных пунктов различается оценённая вероятность исполнения договора при разнице в сроке на месяц?",
        example_model="lpm",
        units={
            "duration": "мес.",
            "age": "лет",
            "complied": "1 — выполнен, 0 — нарушен",
        },
        source="South German Credit · UCI",
        source_url="https://doi.org/10.24432/C5QG88",
        license="CC BY 4.0",
    ),
    DatasetInfo(
        id="longevity",
        title="Доход и продолжительность жизни",
        description="Страны и территории в 2019 году. Для каждой экономики взяты ВВП на душу, ожидаемая продолжительность жизни при рождении и урбанизация. Каждая экономика имеет одинаковый вес.",
        columns=("code", "economy", "gdp_pc", "urban", "life_expectancy"),
        labels={
            "code": "Код",
            "economy": "Экономика",
            "gdp_pc": "ВВП на душу",
            "urban": "Городское население",
            "life_expectancy": "Ожидаемая продолжительность жизни",
        },
        y="life_expectancy",
        x=("gdp_pc",),
        collection="Всемирный банк",
        observations=211,
        question="Какая разница в годах жизни соответствует удвоению ВВП на душу в модели с ln(ВВП)?",
        example_model="level_log",
        units={
            "code": "код Всемирного банка",
            "economy": "название",
            "gdp_pc": "долл. США на человека",
            "urban": "%",
            "life_expectancy": "годы",
        },
        source=WDI_SOURCE,
        source_url=WDI_URL,
        license="CC BY 4.0",
    ),
    DatasetInfo(
        id="trade",
        title="Размер экономики и внешняя торговля",
        description="Поперечный срез экономик за 2019 год. Торговая открытость — сумма экспорта и импорта товаров и услуг в процентах к ВВП. Она может превышать 100%.",
        columns=("code", "economy", "population", "gdp_pc", "trade"),
        labels={
            "code": "Код",
            "economy": "Экономика",
            "population": "Население",
            "gdp_pc": "ВВП на душу",
            "trade": "Внешнеторговый оборот к ВВП",
        },
        y="trade",
        x=("population",),
        collection="Всемирный банк",
        observations=183,
        question="Какой относительной разнице в открытости экономики соответствует разница численности населения на 1%?",
        example_model="log_log",
        units={
            "code": "код Всемирного банка",
            "economy": "название",
            "population": "человек",
            "gdp_pc": "долл. США на человека",
            "trade": "% ВВП",
        },
        source=WDI_SOURCE,
        source_url=WDI_URL,
        license="CC BY 4.0",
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
