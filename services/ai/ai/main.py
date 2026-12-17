"""Composition root: nơi DUY NHẤT nối implementation thật vào app."""

from collections.abc import AsyncIterator, Callable
from contextlib import AbstractContextManager, asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from ai.container import Container, build_container
from ai.deps import ContainerDep
from ai.errors import AppError, ErrorCode
from ai.http_errors import MESSAGES, install_error_handlers
from ai.routes import archive, assess

ContainerFactory = Callable[[], AbstractContextManager[Container]]


def create_app(container_factory: ContainerFactory = build_container) -> FastAPI:
    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        with container_factory() as container:
            application.state.container = container
            yield

    application = FastAPI(title="TicketFlow Edu AI", lifespan=lifespan)
    install_error_handlers(application)
    application.include_router(archive.router)
    application.include_router(assess.router)

    @application.get("/health")
    def health(container: ContainerDep) -> JSONResponse:
        try:
            container.check_health()
        except Exception as exc:
            code = ErrorCode.SERVICE_UNAVAILABLE
            raise AppError(code, MESSAGES[code], {"cause": type(exc).__name__}) from exc
        return JSONResponse({"status": "ok"})

    return application


app = create_app()
