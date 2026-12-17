import hmac
from typing import Annotated

from fastapi import Header

from ai.deps import ContainerDep
from ai.errors import AppError, ErrorCode
from ai.http_errors import MESSAGES


def require_internal_token(
    container: ContainerDep,
    x_internal_token: Annotated[str, Header()] = "",
) -> None:
    """Chỉ api (Nest) gọi được ai. Trình duyệt không bao giờ gọi thẳng service này."""
    expected = container.settings.ai_internal_token.get_secret_value()
    if not expected or not hmac.compare_digest(x_internal_token, expected):
        code = ErrorCode.UNAUTHENTICATED
        raise AppError(code, MESSAGES[code])
