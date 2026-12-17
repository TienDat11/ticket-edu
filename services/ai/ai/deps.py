from typing import Annotated, cast

from fastapi import Depends, Request

from ai.container import Container


def get_container(request: Request) -> Container:
    return cast("Container", request.app.state.container)  # main.py gắn lúc khởi động


ContainerDep = Annotated[Container, Depends(get_container)]
