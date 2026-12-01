from fastapi import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send


class ModelBodyLimit:
    """Bound JSON input before FastAPI allocates and validates the decoded table."""

    def __init__(self, app: ASGIApp, max_bytes: int = 16 * 1024**2):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http" or scope["path"] not in (
            "/api/regression",
            "/api/manual",
            "/api/tests",
        ):
            await self.app(scope, receive, send)
            return

        message = "Данные модели превышают допустимые 16 МиБ."
        length = dict(scope["headers"]).get(b"content-length", b"")
        if length.isdigit() and (len(length) > 16 or int(length) > self.max_bytes):
            await JSONResponse({"detail": message}, status_code=413)(
                scope, receive, send
            )
            return

        total = 0

        async def limited_receive() -> Message:
            nonlocal total
            event = await receive()
            total += len(event.get("body", b""))
            if total > self.max_bytes:
                raise HTTPException(413, message)
            return event

        await self.app(scope, limited_receive, send)
