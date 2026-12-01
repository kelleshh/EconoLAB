from contextlib import asynccontextmanager
from pathlib import Path

from dishka import make_async_container
from dishka.integrations.fastapi import setup_dishka
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from econolab.api.limits import ModelBodyLimit
from econolab.api.routes import router
from econolab.application.ports import UnknownDataset
from econolab.di import LabProvider
from econolab.domain.regression import RegressionError


STATIC = Path(__file__).parent / "static"


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        yield
    finally:
        await app.state.dishka_container.close()


def create_app() -> FastAPI:
    app = FastAPI(title="EconoLAB", lifespan=lifespan, docs_url=None, redoc_url=None)
    app.include_router(router)
    app.mount("/static", StaticFiles(directory=STATIC), name="static")
    app.add_middleware(ModelBodyLimit)
    setup_dishka(make_async_container(LabProvider()), app)

    @app.exception_handler(UnknownDataset)
    async def unknown_dataset(request: Request, error: UnknownDataset):
        return JSONResponse({"detail": str(error)}, status_code=404)

    @app.exception_handler(RegressionError)
    async def invalid_model(request: Request, error: RegressionError):
        return JSONResponse({"detail": str(error)}, status_code=422)

    @app.exception_handler(RequestValidationError)
    async def invalid_input(request: Request, error: RequestValidationError):
        location = ".".join(map(str, error.errors()[0]["loc"][1:]))
        detail = (
            f"Проверьте значение поля «{location}»."
            if location
            else "Проверьте формат запроса."
        )
        return JSONResponse({"detail": detail}, status_code=422)

    @app.get("/", include_in_schema=False)
    async def index():
        return FileResponse(STATIC / "index.html")

    @app.get("/health", include_in_schema=False)
    async def health():
        return {"status": "ok"}

    return app


app = create_app()
