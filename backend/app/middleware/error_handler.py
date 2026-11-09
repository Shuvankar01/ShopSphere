from fastapi import Request
from fastapi.responses import JSONResponse
from app.core.config import settings
from app.core.exceptions import BaseAPIException
from app.core.logging import logger


def _cors_headers(request: Request) -> dict[str, str]:
    """Echo an allowed Origin for responses produced outside CORSMiddleware.

    `Exception` handlers run in Starlette's outermost ServerErrorMiddleware,
    which sits outside user middleware, so its 500 responses would otherwise
    be invisible to browsers. Only configured origins are echoed and
    credentials are allowed explicitly (never a wildcard).
    """
    origin = request.headers.get("origin")
    if not origin:
        return {}
    allowed = {str(o) for o in settings.BACKEND_CORS_ORIGINS}
    if origin not in allowed:
        return {}
    return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Vary": "Origin",
    }


async def api_exception_handler(request: Request, exc: BaseAPIException):
    headers = dict(exc.headers or {})
    headers.update(_cors_headers(request))
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
        headers=headers,
    )


async def general_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
        headers=_cors_headers(request),
    )
