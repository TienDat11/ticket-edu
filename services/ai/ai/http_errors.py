"""Đổi mọi lỗi thành JSON {code, message, details?}. Service ai không có trang giao diện."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from ai.errors import AppError, ErrorCode

log = logging.getLogger(__name__)

_HTTP_CODE = {401: ErrorCode.UNAUTHENTICATED, 403: ErrorCode.FORBIDDEN, 404: ErrorCode.NOT_FOUND}
MESSAGES = {
    ErrorCode.NOT_FOUND: "Không tìm thấy đường dẫn này.",
    ErrorCode.UNAUTHENTICATED: "Thiếu hoặc sai mã nội bộ giữa api và ai.",
    ErrorCode.FORBIDDEN: "Không có quyền gọi đường dẫn này.",
    ErrorCode.INTERNAL_ERROR: "Service ai gặp lỗi. Vui lòng thử lại sau ít phút.",
    ErrorCode.VALIDATION_ERROR: "Dữ liệu gửi lên chưa hợp lệ.",
    ErrorCode.SERVICE_UNAVAILABLE: "Service ai chưa sẵn sàng hoặc mất kết nối.",
}


def _json(err: AppError) -> JSONResponse:
    return JSONResponse(err.to_body(), status_code=err.status)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError) -> JSONResponse:
        return _json(exc)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        fields = {".".join(str(p) for p in e["loc"][1:]) or "body": e["msg"] for e in exc.errors()}
        code = ErrorCode.VALIDATION_ERROR
        return _json(AppError(code, MESSAGES[code], {"fields": fields}))

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = _HTTP_CODE.get(exc.status_code, ErrorCode.INTERNAL_ERROR)
        return _json(AppError(code, MESSAGES[code]))

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception) -> JSONResponse:
        log.error("unhandled error", exc_info=exc)
        code = ErrorCode.INTERNAL_ERROR
        return _json(AppError(code, MESSAGES[code]))
