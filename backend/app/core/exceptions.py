from typing import Any, Optional


class AppError(Exception):
    """Base application error mapped to safe JSON HTTP responses without stack traces."""

    def __init__(
        self,
        message: str,
        status_code: int = 400,
        code: str = "BAD_REQUEST",
        details: Optional[dict[str, Any]] = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.details = details or {}


class UnauthorizedError(AppError):
    def __init__(self, message: str = "Authentication required") -> None:
        super().__init__(message=message, status_code=401, code="UNAUTHORIZED")


class ForbiddenError(AppError):
    def __init__(self, message: str = "Insufficient permissions") -> None:
        super().__init__(message=message, status_code=403, code="FORBIDDEN")


class NotFoundError(AppError):
    def __init__(self, resource: str = "Resource") -> None:
        super().__init__(message=f"{resource} not found", status_code=404, code="NOT_FOUND")


class ConflictError(AppError):
    def __init__(self, message: str = "Resource conflict") -> None:
        super().__init__(message=message, status_code=409, code="CONFLICT")


class RateLimitError(AppError):
    def __init__(self, message: str = "Too many requests. Please slow down.") -> None:
        super().__init__(message=message, status_code=429, code="RATE_LIMITED")


class ServiceUnavailableError(AppError):
    def __init__(self, message: str = "Required external service is not configured") -> None:
        super().__init__(message=message, status_code=503, code="SERVICE_UNAVAILABLE")
