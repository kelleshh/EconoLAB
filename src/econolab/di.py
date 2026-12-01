from dishka import Provider, Scope, provide

from econolab.application.ports import CsvReader, DatasetCatalog, Estimator
from econolab.application.use_cases.analysis import EstimateRegression
from econolab.application.use_cases.datasets import BrowseDatasets, ImportCsv
from econolab.infrastructure.catalog import BundledCatalog
from econolab.infrastructure.csv_reader import DelimitedCsvReader
from econolab.infrastructure.regression import StatsmodelsEstimator


class LabProvider(Provider):
    scope = Scope.APP

    csv_reader = provide(DelimitedCsvReader, provides=CsvReader)
    catalog = provide(BundledCatalog, provides=DatasetCatalog)
    estimator = provide(StatsmodelsEstimator, provides=Estimator)
    browse_datasets = provide(BrowseDatasets)
    import_csv = provide(ImportCsv)
    estimate_regression = provide(EstimateRegression)
