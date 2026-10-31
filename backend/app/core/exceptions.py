"""Domain exceptions and their mapping to HTTP responses.

Services raise these exceptions and never know about HTTP. The status codes live
only in the mapping below, which register_exception_handlers() applies.
"""

from fastapi import FastAPI, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class AppError(Exception):
    """Base class for all expected application errors."""

    default_message = "Application error"

    def __init__(self, message: str | None = None) -> None:
        self.message = message or self.default_message
        super().__init__(self.message)


class NotFoundError(AppError):
    # Also used when a record belongs to another user, so its existence is not revealed
    default_message = "Resource not found"


class EmailAlreadyRegisteredError(AppError):
    default_message = "Email is already registered"


class InvalidCredentialsError(AppError):
    # Same message for "unknown email" and "wrong password", so emails can't be probed
    default_message = "Incorrect Email or Password"


class AuthenticationError(AppError):
    # Missing, invalid, expired or revoked token
    default_message = "Could not validate credentials"


class FileTooLargeError(AppError):
    default_message = "File is too large"


class UnsupportedFileTypeError(AppError):
    default_message = "Only PDF and DOCX files are allowed"


class CVLimitReachedError(AppError):
    default_message = "CV limit reached"


_STATUS_CODES: dict[type[AppError], int] = {
    NotFoundError: status.HTTP_404_NOT_FOUND,
    EmailAlreadyRegisteredError: status.HTTP_409_CONFLICT,
    InvalidCredentialsError: status.HTTP_401_UNAUTHORIZED,
    AuthenticationError: status.HTTP_401_UNAUTHORIZED,
    FileTooLargeError: status.HTTP_413_CONTENT_TOO_LARGE,
    UnsupportedFileTypeError: status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
    CVLimitReachedError: status.HTTP_409_CONFLICT,
}


async def _app_error_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, AppError)
    status_code = _STATUS_CODES.get(type(exc), status.HTTP_400_BAD_REQUEST)
    headers = (
        {"WWW-Authenticate": "Bearer"} if status_code == status.HTTP_401_UNAUTHORIZED else None
    )
    # Same shape as FastAPI's own errors: {"detail": "..."}
    return JSONResponse(status_code=status_code, content={"detail": exc.message}, headers=headers)


async def _validation_error_handler(request: Request, exc: Exception) -> JSONResponse:
    # FastAPI's default 422 echoes the submitted value ("input") back, which would
    # include passwords. Keep only where the error is and what is wrong.
    assert isinstance(exc, RequestValidationError)
    errors = [{"loc": err["loc"], "msg": err["msg"], "type": err["type"]} for err in exc.errors()]
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": jsonable_encoder(errors)},
    )


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, _app_error_handler)
    app.add_exception_handler(RequestValidationError, _validation_error_handler)
