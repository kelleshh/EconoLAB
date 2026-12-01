from dataclasses import asdict
from typing import Annotated, Literal

from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter, HTTPException, Query, Request
from starlette.concurrency import run_in_threadpool

from econolab.api.schemas import ManualRequest, ModelRequest, TestRequest
from econolab.application.use_cases.analysis import EstimateRegression, evaluate_manual
from econolab.application.use_cases.hypotheses import test_columns
from econolab.application.use_cases.datasets import BrowseDatasets, ImportCsv
from econolab.application.use_cases.simulations import (
    simulate_collinearity,
    simulate_heteroskedasticity,
)


from econolab.domain.specifications import MODELS


router = APIRouter(prefix="/api", route_class=DishkaRoute)
CSV_LIMIT = 5 * 1024**2


@router.get("/models")
async def list_models():
    return [asdict(model) for model in MODELS.values()]


@router.get("/datasets")
async def list_datasets(use_case: FromDishka[BrowseDatasets]):
    return use_case.list()


@router.get("/datasets/{dataset_id}")
async def get_dataset(dataset_id: str, use_case: FromDishka[BrowseDatasets]):
    return await run_in_threadpool(use_case.read, dataset_id)


@router.post(
    "/csv",
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {"text/csv": {"schema": {"type": "string", "format": "binary"}}},
        }
    },
)
async def import_csv(
    request: Request,
    use_case: FromDishka[ImportCsv],
    delimiter: Literal["comma", "semicolon"] = "comma",
    decimal: Literal["dot", "comma"] = "dot",
):
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > CSV_LIMIT:
            raise HTTPException(413, "CSV превышает допустимые 5 МиБ.")
        body.extend(chunk)
    separator = "," if delimiter == "comma" else ";"
    decimal_mark = "." if decimal == "dot" else ","
    return await run_in_threadpool(use_case, body, separator, decimal_mark)


@router.post("/regression")
async def estimate(spec: ModelRequest, use_case: FromDishka[EstimateRegression]):
    return await run_in_threadpool(
        use_case,
        spec.table(),
        spec.y,
        spec.x,
        spec.covariance,
        spec.drop_missing,
        spec.specification,
        spec.extended,
    )


@router.post("/manual")
async def evaluate(spec: ManualRequest):
    return await run_in_threadpool(
        evaluate_manual,
        spec.table(),
        spec.y,
        spec.x,
        spec.coefficients,
        spec.drop_missing,
    )


@router.get("/simulations/collinearity")
async def collinearity(rho: Annotated[float, Query(ge=-1, le=1)] = 0):
    return simulate_collinearity(rho)


@router.get("/simulations/heteroskedasticity")
async def heteroskedasticity(a: Annotated[float, Query(ge=0, le=1)] = 0):
    return simulate_heteroskedasticity(a)


@router.post("/tests")
async def hypothesis_test(spec: TestRequest):
    return await run_in_threadpool(
        test_columns,
        spec.table(),
        spec.test,
        spec.first,
        spec.second,
        spec.null_value,
        spec.drop_missing,
    )
