"""Application error hierarchy.

``AppError`` carries a stable machine ``code``, HTTP status and optional
``details``. The DRF exception handler renders these into the unified envelope
(06-api/errors.md). Business/service code should raise these instead of DRF
exceptions when a stable ``code`` matters.
"""

from __future__ import annotations

from typing import Any

from .api.errors import DEFAULT_HTTP_STATUS, ErrorCode


class AppError(Exception):
    code: str = ErrorCode.INTERNAL_ERROR
    http_status: int = 500
    default_message: str = "Хатои дохилӣ."

    def __init__(
        self,
        message: str | None = None,
        *,
        code: str | None = None,
        details: Any = None,
        http_status: int | None = None,
    ) -> None:
        self.code = code or self.code
        self.message = message or self.default_message
        self.details = details
        self.http_status = (
            http_status
            if http_status is not None
            else DEFAULT_HTTP_STATUS.get(self.code, self.http_status)
        )
        super().__init__(self.message)


class ValidationError(AppError):
    code = ErrorCode.VALIDATION_ERROR
    http_status = 400
    default_message = "Маълумоти воридшуда нодуруст аст."


class AuthenticationRequired(AppError):
    code = ErrorCode.AUTHENTICATION_REQUIRED
    http_status = 401
    default_message = "Аутентификатсия лозим аст."


class InvalidCredentials(AppError):
    code = ErrorCode.INVALID_CREDENTIALS
    http_status = 401
    default_message = "Маълумоти воридшавӣ нодуруст аст."


class AccountInactive(AppError):
    code = ErrorCode.ACCOUNT_INACTIVE
    http_status = 403
    default_message = "Ҳисоб фаъол нест."


class PermissionDenied(AppError):
    code = ErrorCode.PERMISSION_DENIED
    http_status = 403
    default_message = "Иҷозат дода нашуд."


class ScopeDenied(AppError):
    code = ErrorCode.SCOPE_DENIED
    http_status = 403
    default_message = "Доираи дастрасӣ иҷозат намедиҳад."


class CompanyRequired(AppError):
    code = ErrorCode.COMPANY_REQUIRED
    http_status = 400
    default_message = "Контексти ширкат лозим аст."


class CompanyInactive(AppError):
    code = ErrorCode.COMPANY_INACTIVE
    http_status = 403
    default_message = "Ширкат фаъол нест."


class MembershipRequired(AppError):
    code = ErrorCode.MEMBERSHIP_REQUIRED
    http_status = 403
    default_message = "Узвият дар ин ширкат лозим аст."


class MembershipInactive(AppError):
    code = ErrorCode.MEMBERSHIP_INACTIVE
    http_status = 403
    default_message = "Узвият фаъол нест."


class TenantMismatch(AppError):
    """CRITICAL: attempt to reach another tenant's resource past the manager."""

    code = ErrorCode.TENANT_MISMATCH
    http_status = 403
    default_message = "Ресурс ба ширкати дигар тааллуқ дорад."


class NotFound(AppError):
    code = ErrorCode.NOT_FOUND
    http_status = 404
    default_message = "Ёфт нашуд."


class Conflict(AppError):
    code = ErrorCode.CONFLICT
    http_status = 409
    default_message = "Ихтилоф."


class ExpectedVersionRequired(AppError):
    """Version-и интизорӣ (``expected_version``) барои mutation ҳатмист."""

    code = ErrorCode.EXPECTED_VERSION_REQUIRED
    http_status = 400
    default_message = "Майдони expected_version ҳатмист."


class InvalidExpectedVersion(AppError):
    """``expected_version`` бояд integer-и ғайриманфӣ бошад."""

    code = ErrorCode.INVALID_EXPECTED_VERSION
    http_status = 400
    default_message = "Қимати expected_version нодуруст аст."


class StaleVersion(Conflict):
    """Version кӯҳна аст — сабтро корбари дигар тағйир додааст."""

    def __init__(
        self,
        *,
        entity_type: str,
        entity_id: Any,
        expected: int | None = None,
        current: int | None = None,
    ) -> None:
        super().__init__(
            "Маълумот аз ҷониби корбари дигар тағйир ёфтааст.",
            code=ErrorCode.STALE_VERSION,
            details={
                "reason": "row_version_mismatch",
                "entity_type": entity_type,
                "entity_id": str(entity_id),
                "expected_version": expected,
                "current_version": current,
                "expected_row_version": expected,
                "current_row_version": current,
            },
        )


class BusinessRuleViolation(AppError):
    code = ErrorCode.BUSINESS_RULE_VIOLATION
    http_status = 422
    default_message = "Қоидаи бизнес вайрон шуд."


class ImmutableRecord(AppError):
    code = ErrorCode.IMMUTABLE_RECORD
    http_status = 409
    default_message = "Сабт тағйирнопазир аст; сторно лозим."


class RateLimited(AppError):
    code = ErrorCode.RATE_LIMITED
    http_status = 429
    default_message = "Аз ҳад зиёд дархост."


class ServiceUnavailable(AppError):
    code = ErrorCode.SERVICE_UNAVAILABLE
    http_status = 503
    default_message = "Хизматрасонӣ дастнорас аст."


# --- Property inventory (Phase 2) -------------------------------------------
class HierarchyMismatch(AppError):
    code = ErrorCode.HIERARCHY_MISMATCH
    http_status = 400
    default_message = "Иерархия мувофиқ нест."


class CrossTenantReference(AppError):
    code = ErrorCode.CROSS_TENANT_REFERENCE
    http_status = 400
    default_message = "Истинод ба ширкати дигар иҷозат нест."


class DuplicateUnit(AppError):
    code = ErrorCode.DUPLICATE_UNIT
    http_status = 409
    default_message = "Unit бо ин рақам аллакай вуҷуд дорад."


class InvalidStatusTransition(AppError):
    code = ErrorCode.INVALID_STATUS_TRANSITION
    http_status = 409
    default_message = "Гузариши ҳолат иҷозат дода намешавад."


class InvalidPrice(AppError):
    code = ErrorCode.INVALID_PRICE
    http_status = 422
    default_message = "Нарх нодуруст аст."


class DiscountOutOfRange(AppError):
    code = ErrorCode.DISCOUNT_OUT_OF_RANGE
    http_status = 422
    default_message = "Тахфиф аз ҳудуди иҷозатдодашуда берун аст."


class BulkLimitExceeded(AppError):
    code = ErrorCode.BULK_LIMIT_EXCEEDED
    http_status = 422
    default_message = "Ҳадди амалиёти оммавӣ гузашт."


class ImportInvalidFile(AppError):
    code = ErrorCode.IMPORT_INVALID_FILE
    http_status = 400
    default_message = "Файли воридот нодуруст аст."


class ImportNotReady(AppError):
    code = ErrorCode.IMPORT_NOT_READY
    http_status = 409
    default_message = "Воридот барои тасдиқ омода нест."
