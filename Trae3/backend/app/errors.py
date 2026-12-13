"""统一的 API 错误响应：结构化中文错误，避免 500 裸奔。"""

from fastapi.responses import JSONResponse


def api_error(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"code": code, "message": message})
