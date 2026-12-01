from collections import Counter

import pytest

from econolab.application.tables import select_sample
from econolab.domain.specifications import Design
from econolab.infrastructure.catalog import DATASETS, BundledCatalog
from econolab.infrastructure.csv_reader import DelimitedCsvReader
from econolab.infrastructure.regression import StatsmodelsEstimator


@pytest.mark.parametrize("info", DATASETS, ids=lambda info: info.id)
def test_catalog_entry_supports_its_classroom_example(info):
    catalog = BundledCatalog(DelimitedCsvReader())
    _, table = catalog.read(info.id)
    assert set(table.columns) == set(info.labels) == set(info.units)
    assert info.observations == len(table.rows)
    sample = select_sample(table, info.y, info.x, drop_missing=False).sample
    design = Design.for_sample(info.example_model, sample)
    transformed = design.transform(sample)
    covariance = "HC3" if info.example_model == "lpm" else "classical"
    model = StatsmodelsEstimator().fit(transformed, covariance)
    assert model["rank"] == len(transformed.names) + 1


def test_source_coding_and_missing_values_survive_import():
    catalog = BundledCatalog(DelimitedCsvReader())
    _, credit = catalog.read("credit")
    outcome = credit.columns.index("complied")
    assert Counter(row[outcome] for row in credit.rows) == {1: 700, 0: 300}

    _, cars = catalog.read("cars")
    horsepower = cars.columns.index("horsepower")
    assert sum(row[horsepower] is None for row in cars.rows) == 6

    for dataset_id in ("trade", "longevity"):
        _, table = catalog.read(dataset_id)
        economy_codes = [row[table.columns.index("code")] for row in table.rows]
        assert len(set(economy_codes)) == len(table.rows)
        assert {"WLD", "HIC", "EUU"}.isdisjoint(economy_codes)
