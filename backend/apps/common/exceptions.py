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


# --- CRM: контактҳо (Phase 2 CRM) -------------------------------------------
class DuplicateContact(AppError):
    """Контакти дигар бо ҳамон телефон ё email аллакай вуҷуд дорад.

    ``details`` ҳатман ID-и контакт(ҳо)-и такрориро дар бар мегирад, то UI
    тавонад фавран «кушодан»-и контакти мавҷударо пешниҳод кунад ва оператор
    сабти дуюмро тасодуфан насозад. Ин ҳолати 409 аст, на 400: маълумоти
    воридшуда худ дуруст аст — танҳо ҳолати ҷории база онро қабул намекунад.
    """

    code = ErrorCode.DUPLICATE_CONTACT
    http_status = 409
    default_message = "Контакт бо ин телефон ё email аллакай вуҷуд дорад."


class ContactMergeConflict(AppError):
    """Муттаҳидсозии контактҳо дар ин ҳолат иҷро шуда наметавонад.

    Масалан контакти ҳадаф ва манбаъ як сабтанд, ё контакти ҳадаф аллакай дар
    бойгонӣ аст. Ҳолати кӯҳна будани ``row_version`` бошад ``stale_version``
    медиҳад, на ин код — ду сабаб набояд бо ҳам омехта шаванд, зеро вокуниши
    клиент ба онҳо гуногун аст (аз нав хондан ва такрор ё рад кардани амал).
    """

    code = ErrorCode.CONTACT_MERGE_CONFLICT
    http_status = 409
    default_message = "Муттаҳидсозии контактҳо иҷро шуда наметавонад."


# --- CRM: lead ва opportunity (Phase 3) -------------------------------------
class InvalidLeadTransition(AppError):
    """Гузариши ҳолати lead ба матритсаи иҷозатдодашуда мувофиқ нест.

    Ҷудо аз ``InvalidStatusTransition``-и объект нигоҳ дошта мешавад, то клиент
    аз рӯи код фаҳмад, ки маҳз кадом домен гузаришро рад кард — ҳарду 409-анд,
    вале UI-и lead ва UI-и inventory ба онҳо ба таври гуногун вокуниш мекунанд.
    """

    code = ErrorCode.INVALID_LEAD_TRANSITION
    http_status = 409
    default_message = "Гузариши ҳолати lead иҷозат дода намешавад."


class LeadAlreadyConverted(AppError):
    """Lead аллакай ба deal табдил ёфтааст ва ҳолаташ дигар тағйир намеёбад."""

    code = ErrorCode.LEAD_ALREADY_CONVERTED
    http_status = 409
    default_message = "Ин lead аллакай ба deal табдил ёфтааст."


class InvalidDealStageTransition(AppError):
    """Ҳаракати марҳилаи deal иҷозат дода намешавад."""

    code = ErrorCode.INVALID_DEAL_STAGE_TRANSITION
    http_status = 409
    default_message = "Гузариши марҳилаи deal иҷозат дода намешавад."


class MissingStageRequirements(AppError):
    """Талаботи марҳилаи ҳадаф иҷро нашудааст.

    ``details["missing"]`` рӯйхати ДАҚИҚи он чи намерасадро дар бар мегирад, то
    frontend ба корбар маҳз қадами навбатиро нишон диҳад, на паёми умумӣ.
    """

    code = ErrorCode.MISSING_STAGE_REQUIREMENTS
    http_status = 422
    default_message = "Талаботи ин марҳила иҷро нашудааст."


class DuplicateUnitInterest(AppError):
    """Дар ҳамин deal ҳамин объект аллакай таваҷҷуҳи ФАЪОЛ дорад.

    Ин хато ду манбаъ дорад ва ҳарду ҳатмист: санҷиши ошкорои қабати service
    (паёми фаҳмо бо ID-и сатри мавҷуда) ва ``IntegrityError``-и constraint-и
    ``uq_unit_interest_opp_unit``. Дуюмаш ҳимояи охирин аст — маҳз ӯ ду
    transaction-и ҳамзамонро, ки ҳарду «дубликат нест»-ро диданд, аз ҳам ҷудо
    мекунад. Дар ҳарду ҳолат клиент ҳамон як коди 409-ро мебинад, на 500.
    """

    code = ErrorCode.DUPLICATE_UNIT_INTEREST
    http_status = 409
    default_message = "Барои ин deal ин объект аллакай таваҷҷуҳи фаъол дорад."


# --- CRM: фаъолият ва ёддошт (Phase 3) --------------------------------------
class InvalidActivityTransition(AppError):
    """Гузариши ҳолати фаъолият ба матритсаи иҷозатдодашуда мувофиқ нест.

    Ҷудо аз ``InvalidLeadTransition`` ва ``InvalidStatusTransition`` нигоҳ дошта
    мешавад: ҳар се 409-анд, вале клиент бояд аз рӯи код фаҳмад, ки КАДОМ домен
    гузаришро рад кард — вокуниши UI ба онҳо тамоман гуногун аст (кушодани
    ҷадвали фаъолият, саҳифаи lead ё корти объект).
    """

    code = ErrorCode.INVALID_ACTIVITY_TRANSITION
    http_status = 409
    default_message = "Гузариши ҳолати фаъолият иҷозат дода намешавад."


class ActivityScheduleConflict(AppError):
    """Иҷрокунанда дар ҳамон фосилаи вақт фаъолияти дигари кушода дорад.

    Ин ҳимояи маълумот нест, балки ҳимояи ҷадвали корӣ: ду вохӯрии ҳамзамон
    маънои онро дорад, ки яке аз мизоҷон бе агент мемонад. Бинобар ин рад
    ПЕШФАРЗ аст, вале ``allow_overlap=True`` онро бо ҷавобгарии ошкорои
    иҷрокунанда мекушояд — баъзан зангҳо воқеан ба ҳам мерасанд.
    """

    code = ErrorCode.ACTIVITY_SCHEDULE_CONFLICT
    http_status = 409
    default_message = "Иҷрокунанда дар ин фосилаи вақт фаъолияти дигар дорад."


class NoteNotCurrent(AppError):
    """Ревизия танҳо аз сатри ҶОРИИ занҷири ёддошт сохта мешавад.

    400 аст, на 409: ин хатои худи дархост аст — клиент ID-и ревизияи кӯҳнаро
    фиристодааст. Такрори ҳамон дархост ҳеҷ гоҳ кор намекунад; клиент бояд ба
    сатри ҷории занҷир гузарад. ``details["current_note_id"]`` маҳз ҳаминро
    нишон медиҳад, то UI онро худкор кушода тавонад.
    """

    code = ErrorCode.NOTE_NOT_CURRENT
    http_status = 400
    default_message = "Танҳо ревизияи ҷории ёддошт таҳрир мешавад."


# --- Банди объект (Phase 3 — reservations) ----------------------------------
class UnitNotAvailable(AppError):
    """Ҳолати ҷории объект гузоштани банди навро иҷозат намедиҳад.

    Масалан объект аллакай фурӯхта шуд, бекор карда шуд, ба бойгонӣ рафт ё
    барои фурӯш баста шудааст — ҳеҷ кадоме аз онҳо «муваққатан машғул» нест,
    бинобар ин такрори дархост ҳам натиҷа намедиҳад.
    """

    code = ErrorCode.UNIT_NOT_AVAILABLE
    http_status = 409
    default_message = "Объект барои банд дастрас нест."


class UnitAlreadyReserved(Conflict):
    """Объект аллакай банди фаъол дорад — инварианти «як объект, як банд».

    Ин хато ду манбаъ дорад: санҷиши ошкорои қабати service ва
    ``IntegrityError``-и constraint-и ``uq_reservation_active_unit``. Дуюмаш
    ҳимояи охирин аст — маҳз ӯ ду transaction-и ҳамзамонро аз ҳам ҷудо мекунад.
    """

    code = ErrorCode.UNIT_ALREADY_RESERVED
    http_status = 409
    default_message = "Объект аллакай банд карда шудааст."


class ReservationExpired(AppError):
    """Мӯҳлати банд гузаштааст — амали дархостшуда дигар маъно надорад."""

    code = ErrorCode.RESERVATION_EXPIRED
    http_status = 409
    default_message = "Мӯҳлати банд гузаштааст."


class ReservationConflict(Conflict):
    """Низои умумии банд (масалан дарозкунӣ аз ҳадди иҷозатдодашуда берун).

    Зерсинфи ``Conflict`` аст, на ``AppError``. Ин муҳим аст: ҳамон ҳолати
    воқеӣ вобаста ба база хатои гуногун медиҳад. Дар SQLite паёми
    ``IntegrityError`` номи constraint-ро НАДОРАД, бинобар ин mapper ба
    ``Conflict``-и умумӣ мефарояд; дар PostgreSQL ном ҳаст ва синфи мушаххас
    бармегардад. Агар иерархия ҳамвор бошад, ``except Conflict`` дар як база
    кор мекунад ва дар дигаре не."""

    code = ErrorCode.RESERVATION_CONFLICT
    http_status = 409
    default_message = "Низои банд."


class ReservationNotActive(AppError):
    """Банд дар ҳолате нест, ки ин амалро иҷозат диҳад."""

    code = ErrorCode.RESERVATION_NOT_ACTIVE
    http_status = 409
    default_message = "Банд фаъол нест."


class ReservationAlreadyConfirmed(AppError):
    """Банд аллакай тасдиқ шудааст.

    ``confirm``-и такрорӣ ин хаторо НАМЕдиҳад — он идемпотент аст ва ҳамон
    сатрро бармегардонад. Ин хато барои амалҳои дигар аст (масалан
    дарозкунии банди аллакай тасдиқшуда).
    """

    code = ErrorCode.RESERVATION_ALREADY_CONFIRMED
    http_status = 409
    default_message = "Банд аллакай тасдиқ шудааст."


class InvalidHoldDuration(AppError):
    """Мӯҳлати дархостшудаи банд аз ҳудуди иҷозатдодашуда берун аст."""

    code = ErrorCode.INVALID_HOLD_DURATION
    http_status = 400
    default_message = "Мӯҳлати банд нодуруст аст."


# =============================================================================
# Phase 5 — идоракунии сохтмон
#
# Ҳар синф ҳамон намунаи болост: код аз ``ErrorCode``, статус аз
# ``DEFAULT_HTTP_STATUS`` (ин ҷо ошкоро такрор мешавад, то хондан осон бошад)
# ва паёми пешфарзи тоҷикӣ. ``details`` дар ҷои даъват дода мешавад.
# =============================================================================


class ConstructionProjectNotFound(AppError):
    code = ErrorCode.CONSTRUCTION_PROJECT_NOT_FOUND
    http_status = 404
    default_message = "Лоиҳаи сохтмон ёфт нашуд."


class WbsNodeNotFound(AppError):
    code = ErrorCode.WBS_NODE_NOT_FOUND
    http_status = 404
    default_message = "Гиреҳи WBS ёфт нашуд."


class WbsCycleDetected(AppError):
    """Гиреҳ ба насли худ кӯчонида шуд — дарахт давра мегирифт."""

    code = ErrorCode.WBS_CYCLE_DETECTED
    http_status = 422
    default_message = "Ҷойивазкунӣ давра месозад."


class WbsMoveInvalid(AppError):
    code = ErrorCode.WBS_MOVE_INVALID
    http_status = 422
    default_message = "Ҷойивазкунии гиреҳ иҷозат дода намешавад."


class ScheduleDateInvalid(AppError):
    code = ErrorCode.SCHEDULE_DATE_INVALID
    http_status = 422
    default_message = "Санаҳои ҷадвал нодурустанд."


class DependencyCycleDetected(AppError):
    code = ErrorCode.DEPENDENCY_CYCLE_DETECTED
    http_status = 422
    default_message = "Вобастагӣ давра месозад."


class DependencyCrossProject(AppError):
    code = ErrorCode.DEPENDENCY_CROSS_PROJECT
    http_status = 422
    default_message = "Вобастагӣ байни ду лоиҳа манъ аст."


class MilestoneTransitionInvalid(AppError):
    code = ErrorCode.MILESTONE_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати marra иҷозат дода намешавад."


class TaskTransitionInvalid(AppError):
    code = ErrorCode.TASK_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати вазифа иҷозат дода намешавад."


class TaskBlockedByDependency(AppError):
    code = ErrorCode.TASK_BLOCKED_BY_DEPENDENCY
    http_status = 422
    default_message = "Вазифа бо вобастагии иҷронашуда баста аст."


class TaskChecklistIncomplete(AppError):
    code = ErrorCode.TASK_CHECKLIST_INCOMPLETE
    http_status = 422
    default_message = "Бандҳои ҳатмии рӯйхати санҷиш пур нашудаанд."


class DailyReportAlreadyExists(AppError):
    code = ErrorCode.DAILY_REPORT_ALREADY_EXISTS
    http_status = 409
    default_message = "Барои ҳамин сана ва баст ҳисобот аллакай мавҷуд аст."


class DailyReportTransitionInvalid(AppError):
    code = ErrorCode.DAILY_REPORT_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати ҳисобот иҷозат дода намешавад."


class ProgressMeasurementInvalid(AppError):
    code = ErrorCode.PROGRESS_MEASUREMENT_INVALID
    http_status = 422
    default_message = "Ченкунии пешрафт нодуруст аст."


class ProgressExceedsPlan(AppError):
    code = ErrorCode.PROGRESS_EXCEEDS_PLAN
    http_status = 422
    default_message = "Ҷамъи ченкунӣ аз миқдори нақшавӣ мегузарад."


class InspectionResultIncomplete(AppError):
    code = ErrorCode.INSPECTION_RESULT_INCOMPLETE
    http_status = 422
    default_message = "Натиҷаи санҷиш нопурра аст."


class InspectionCriticalFailure(AppError):
    """Банди критикӣ афтод — «гузашт» кардани санҷиш манъ аст."""

    code = ErrorCode.INSPECTION_CRITICAL_FAILURE
    http_status = 422
    default_message = "Банди критикӣ афтод — санҷиш гузашта наметавонад."


class DefectTransitionInvalid(AppError):
    code = ErrorCode.DEFECT_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати нуқс иҷозат дода намешавад."


class DefectVerificationRequired(AppError):
    code = ErrorCode.DEFECT_VERIFICATION_REQUIRED
    http_status = 422
    default_message = "Бастани нуқс тасдиқи ҷудогонаро талаб мекунад."


class DocumentRevisionConflict(AppError):
    code = ErrorCode.DOCUMENT_REVISION_CONFLICT
    http_status = 409
    default_message = "Ревизияи ҳуҷҷат бархӯрд мекунад."


class DocumentNotApproved(AppError):
    code = ErrorCode.DOCUMENT_NOT_APPROVED
    http_status = 422
    default_message = "Ҳуҷҷат ҳанӯз тасдиқ нашудааст."


class ConstructionWrongTenant(AppError):
    """Захира ба ширкати дигар тааллуқ дорад — ҳамчун 404 бармегардад."""

    code = ErrorCode.CONSTRUCTION_WRONG_TENANT
    http_status = 404
    default_message = "Захира ёфт нашуд."


class ConstructionLocationInvalid(AppError):
    code = ErrorCode.CONSTRUCTION_LOCATION_INVALID
    http_status = 422
    default_message = "Ҷойгиршавӣ ба ин лоиҳа тааллуқ надорад."


# --- Phase 6: таъминот, анбор ва таҷҳизот ------------------------------------


class SupplierNotFound(AppError):
    code = ErrorCode.SUPPLIER_NOT_FOUND
    http_status = 404
    default_message = "Таъминкунанда ёфт нашуд."


class SupplierBlocked(AppError):
    code = ErrorCode.SUPPLIER_BLOCKED
    http_status = 422
    default_message = "Таъминкунандаи блокшуда ҳуҷҷати нав гирифта наметавонад."


class SupplierDuplicate(AppError):
    code = ErrorCode.SUPPLIER_DUPLICATE
    http_status = 409
    default_message = "Таъминкунанда бо ин рақами андоз аллакай мавҷуд аст."


class MaterialNotFound(AppError):
    code = ErrorCode.MATERIAL_NOT_FOUND
    http_status = 404
    default_message = "Мавод ёфт нашуд."


class MaterialUnitInvalid(AppError):
    code = ErrorCode.MATERIAL_UNIT_INVALID
    http_status = 422
    default_message = "Воҳид ба ин мавод мувофиқ нест."


class UnitConversionInvalid(AppError):
    code = ErrorCode.UNIT_CONVERSION_INVALID
    http_status = 422
    default_message = "Табдили воҳидҳо номумкин аст."


class WarehouseNotFound(AppError):
    code = ErrorCode.WAREHOUSE_NOT_FOUND
    http_status = 404
    default_message = "Анбор ёфт нашуд."


class WarehouseLocationInvalid(AppError):
    code = ErrorCode.WAREHOUSE_LOCATION_INVALID
    http_status = 422
    default_message = "Ҷойгири анбор нодуруст аст."


class StockInsufficient(AppError):
    code = ErrorCode.STOCK_INSUFFICIENT
    http_status = 422
    default_message = "Захираи дастрас намерасад."


class StockNegativeNotAllowed(AppError):
    code = ErrorCode.STOCK_NEGATIVE_NOT_ALLOWED
    http_status = 422
    default_message = "Захираи манфӣ манъ аст."


class StockMovementAlreadyPosted(AppError):
    code = ErrorCode.STOCK_MOVEMENT_ALREADY_POSTED
    http_status = 409
    default_message = "Ҳаракат аллакай пост шудааст."


class StockMovementReversalInvalid(AppError):
    code = ErrorCode.STOCK_MOVEMENT_REVERSAL_INVALID
    http_status = 422
    default_message = "Reversal-и ин ҳаракат номумкин аст."


class StockTransferInvalid(AppError):
    code = ErrorCode.STOCK_TRANSFER_INVALID
    http_status = 422
    default_message = "Интиқол нодуруст аст."


class StockCountAlreadyPosted(AppError):
    code = ErrorCode.STOCK_COUNT_ALREADY_POSTED
    http_status = 409
    default_message = "Барӯйхатгирӣ аллакай пост шудааст."


class PurchaseRequestTransitionInvalid(AppError):
    code = ErrorCode.PURCHASE_REQUEST_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати дархости харид нодуруст аст."


class PurchaseRequestApprovalRequired(AppError):
    code = ErrorCode.PURCHASE_REQUEST_APPROVAL_REQUIRED
    http_status = 422
    default_message = "Дархости харид аввал бояд тасдиқ шавад."


class RfqTransitionInvalid(AppError):
    code = ErrorCode.RFQ_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати RFQ нодуруст аст."


class QuotationInvalid(AppError):
    code = ErrorCode.QUOTATION_INVALID
    http_status = 422
    default_message = "Нархнома нодуруст ё мӯҳлаташ гузаштааст."


class QuotationAwardInvalid(AppError):
    code = ErrorCode.QUOTATION_AWARD_INVALID
    http_status = 422
    default_message = "Award-и ин нархнома номумкин аст."


class PurchaseOrderTransitionInvalid(AppError):
    code = ErrorCode.PURCHASE_ORDER_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати фармоиши харид нодуруст аст."


class PurchaseOrderTotalMismatch(AppError):
    code = ErrorCode.PURCHASE_ORDER_TOTAL_MISMATCH
    http_status = 422
    default_message = "Ҷамъи сатрҳо бо ҷамъи ҳуҷҷат мувофиқ нест."


class GoodsReceiptOverReceipt(AppError):
    code = ErrorCode.GOODS_RECEIPT_OVER_RECEIPT
    http_status = 422
    default_message = "Қабул аз миқдори фармоиш зиёд аст."


class GoodsReceiptAlreadyPosted(AppError):
    code = ErrorCode.GOODS_RECEIPT_ALREADY_POSTED
    http_status = 409
    default_message = "Қабул аллакай пост шудааст."


class ReceivingInspectionFailed(AppError):
    code = ErrorCode.RECEIVING_INSPECTION_FAILED
    http_status = 422
    default_message = "Санҷиши қабул ноком аст."


class MaterialIssueInsufficientStock(AppError):
    code = ErrorCode.MATERIAL_ISSUE_INSUFFICIENT_STOCK
    http_status = 422
    default_message = "Захира барои додани мавод намерасад."


class MaterialConsumptionExceedsIssued(AppError):
    code = ErrorCode.MATERIAL_CONSUMPTION_EXCEEDS_ISSUED
    http_status = 422
    default_message = "Истеъмол аз миқдори додашуда зиёд аст."


class MaterialReturnInvalid(AppError):
    code = ErrorCode.MATERIAL_RETURN_INVALID
    http_status = 422
    default_message = "Баргардонии мавод нодуруст аст."


class EquipmentNotAvailable(AppError):
    code = ErrorCode.EQUIPMENT_NOT_AVAILABLE
    http_status = 422
    default_message = "Таҷҳизот дастрас нест."


class EquipmentAlreadyAssigned(AppError):
    code = ErrorCode.EQUIPMENT_ALREADY_ASSIGNED
    http_status = 409
    default_message = "Таҷҳизот аллакай таъин шудааст."


class EquipmentMaintenanceDue(AppError):
    code = ErrorCode.EQUIPMENT_MAINTENANCE_DUE
    http_status = 422
    default_message = "Мӯҳлати хизматрасонии таҷҳизот расидааст."


class ProcurementWrongTenant(AppError):
    """Объекти таъминот ба ширкати дигар тааллуқ дорад — ҳамчун 404."""

    code = ErrorCode.PROCUREMENT_WRONG_TENANT
    http_status = 404
    default_message = "Объект ёфт нашуд."


class WarehouseWrongTenant(AppError):
    """Объекти анбор ба ширкати дигар тааллуқ дорад — ҳамчун 404."""

    code = ErrorCode.WAREHOUSE_WRONG_TENANT
    http_status = 404
    default_message = "Объект ёфт нашуд."


# --- Phase 7: молияи лоиҳа ---------------------------------------------------


class FinanceWrongTenant(AppError):
    """Объекти молиявӣ ба ширкати дигар тааллуқ дорад — ҳамчун 404."""

    code = ErrorCode.FINANCE_WRONG_TENANT
    http_status = 404
    default_message = "Объект ёфт нашуд."


class CostCodeNotFound(AppError):
    code = ErrorCode.COST_CODE_NOT_FOUND
    http_status = 404
    default_message = "Коди хароҷот ёфт нашуд."


class CostCodeCycle(AppError):
    code = ErrorCode.COST_CODE_CYCLE
    http_status = 422
    default_message = "Дарахти кодҳои хароҷот давра месозад."


class BudgetNotFound(AppError):
    code = ErrorCode.BUDGET_NOT_FOUND
    http_status = 404
    default_message = "Буҷет ёфт нашуд."


class BudgetAlreadyApproved(AppError):
    code = ErrorCode.BUDGET_ALREADY_APPROVED
    http_status = 422
    default_message = "Буҷети тасдиқшуда таҳрир намешавад — версияи нав созед."


class BudgetVersionConflict(AppError):
    code = ErrorCode.BUDGET_VERSION_CONFLICT
    http_status = 409
    default_message = "Бархӯрди версияи буҷет."


class BudgetTotalInvalid(AppError):
    code = ErrorCode.BUDGET_TOTAL_INVALID
    http_status = 422
    default_message = "Ҷамъи буҷет бо сатрҳо мувофиқ нест."


class BudgetApprovalRequired(AppError):
    code = ErrorCode.BUDGET_APPROVAL_REQUIRED
    http_status = 422
    default_message = "Ин амал буҷети тасдиқшударо талаб мекунад."


class EstimateNotFound(AppError):
    code = ErrorCode.ESTIMATE_NOT_FOUND
    http_status = 404
    default_message = "Смета ёфт нашуд."


class EstimateVersionInvalid(AppError):
    code = ErrorCode.ESTIMATE_VERSION_INVALID
    http_status = 422
    default_message = "Версияи смета нодуруст аст."


class ContractNotFound(AppError):
    code = ErrorCode.CONTRACT_NOT_FOUND
    http_status = 404
    default_message = "Шартнома ёфт нашуд."


class ContractValueInvalid(AppError):
    code = ErrorCode.CONTRACT_VALUE_INVALID
    http_status = 422
    default_message = "Маблағи шартнома нодуруст аст."


class ContractLimitExceeded(AppError):
    code = ErrorCode.CONTRACT_LIMIT_EXCEEDED
    http_status = 422
    default_message = "Ҳадди шартнома аз ҳад гузашт."


class CommitmentDuplicate(AppError):
    code = ErrorCode.COMMITMENT_DUPLICATE
    http_status = 409
    default_message = "Барои ин манбаъ ӯҳдадорӣ аллакай мавҷуд аст."


class CommitmentInvalid(AppError):
    code = ErrorCode.COMMITMENT_INVALID
    http_status = 422
    default_message = "Ӯҳдадорӣ нодуруст аст."


class InvoiceNotFound(AppError):
    code = ErrorCode.INVOICE_NOT_FOUND
    http_status = 404
    default_message = "Ҳисобнома ёфт нашуд."


class InvoiceDuplicate(AppError):
    code = ErrorCode.INVOICE_DUPLICATE
    http_status = 409
    default_message = "Ҳисобнома бо ин рақам аз ҳамин таъминкунанда аллакай ҳаст."


class InvoiceTotalInvalid(AppError):
    code = ErrorCode.INVOICE_TOTAL_INVALID
    http_status = 422
    default_message = "Ҷамъи ҳисобнома бо сатрҳо мувофиқ нест."


class InvoiceOverPo(AppError):
    code = ErrorCode.INVOICE_OVER_PO
    http_status = 422
    default_message = "Ҳисобнома аз фармоиши харид зиёд аст."


class InvoiceMatchFailed(AppError):
    code = ErrorCode.INVOICE_MATCH_FAILED
    http_status = 422
    default_message = "Мутобиқати сеҷониба ноком шуд."


class InvoiceAlreadyPaid(AppError):
    code = ErrorCode.INVOICE_ALREADY_PAID
    http_status = 422
    default_message = "Ҳисобнома аллакай пурра пардохт шудааст."


class PaymentInvalid(AppError):
    code = ErrorCode.PAYMENT_INVALID
    http_status = 422
    default_message = "Пардохт нодуруст аст."


class PaymentExceedsOutstanding(AppError):
    code = ErrorCode.PAYMENT_EXCEEDS_OUTSTANDING
    http_status = 422
    default_message = "Пардохт аз қарзи боқимонда зиёд аст."


class PaymentAlreadyReversed(AppError):
    code = ErrorCode.PAYMENT_ALREADY_REVERSED
    http_status = 422
    default_message = "Пардохт аллакай бекор карда шудааст."


class CostAllocationInvalid(AppError):
    code = ErrorCode.COST_ALLOCATION_INVALID
    http_status = 422
    default_message = "Тақсими хароҷот нодуруст аст."


class CostDoubleCount(AppError):
    code = ErrorCode.COST_DOUBLE_COUNT
    http_status = 422
    default_message = "Ҳамин манбаъ аллакай ба хароҷоти воқеӣ рафтааст."


class CostTransferInvalid(AppError):
    code = ErrorCode.COST_TRANSFER_INVALID
    http_status = 422
    default_message = "Интиқоли хароҷот нодуруст аст."


class ForecastInvalid(AppError):
    code = ErrorCode.FORECAST_INVALID
    http_status = 422
    default_message = "Пешбинӣ нодуруст аст."


class ChangeOrderNotFound(AppError):
    code = ErrorCode.CHANGE_ORDER_NOT_FOUND
    http_status = 404
    default_message = "Фармоиши тағйирот ёфт нашуд."


class ChangeOrderAlreadyApplied(AppError):
    code = ErrorCode.CHANGE_ORDER_ALREADY_APPLIED
    http_status = 409
    default_message = "Фармоиши тағйирот аллакай татбиқ шудааст."


class FinancePeriodLocked(AppError):
    code = ErrorCode.FINANCE_PERIOD_LOCKED
    http_status = 422
    default_message = "Давраи молиявӣ баста аст."


# --- Phase 8: workforce ------------------------------------------------------


class WorkerNotFound(AppError):
    code = ErrorCode.WORKER_NOT_FOUND
    http_status = 404
    default_message = "Корманд ёфт нашуд."


class WorkerWrongTenant(AppError):
    code = ErrorCode.WORKER_WRONG_TENANT
    http_status = 404
    default_message = "Корманд ёфт нашуд."


class WorkerNotActive(AppError):
    code = ErrorCode.WORKER_NOT_ACTIVE
    http_status = 422
    default_message = "Корманд фаъол нест."


class WorkerAlreadyTerminated(AppError):
    code = ErrorCode.WORKER_ALREADY_TERMINATED
    http_status = 422
    default_message = "Корманд аллакай аз кор озод шудааст."


class WorkerNumberConflict(AppError):
    code = ErrorCode.WORKER_NUMBER_CONFLICT
    http_status = 409
    default_message = "Рақами корманд банд аст."


class TradeNotFound(AppError):
    code = ErrorCode.TRADE_NOT_FOUND
    http_status = 404
    default_message = "Касб ёфт нашуд."


class SkillNotFound(AppError):
    code = ErrorCode.SKILL_NOT_FOUND
    http_status = 404
    default_message = "Малака ёфт нашуд."


class CertificationExpired(AppError):
    code = ErrorCode.CERTIFICATION_EXPIRED
    http_status = 422
    default_message = "Мӯҳлати сертификат гузаштааст."


class CertificationRequired(AppError):
    code = ErrorCode.CERTIFICATION_REQUIRED
    http_status = 422
    default_message = "Сертификати зарурӣ мавҷуд нест."


class CertificationInvalid(AppError):
    code = ErrorCode.CERTIFICATION_INVALID
    http_status = 422
    default_message = "Сертификат нодуруст аст."


class ContractorNotFound(AppError):
    code = ErrorCode.CONTRACTOR_NOT_FOUND
    http_status = 404
    default_message = "Пудратчӣ ёфт нашуд."


class ContractorBlocked(AppError):
    code = ErrorCode.CONTRACTOR_BLOCKED
    http_status = 422
    default_message = "Пудратчии блокшуда таъиноти нав гирифта наметавонад."


class TeamNotFound(AppError):
    code = ErrorCode.TEAM_NOT_FOUND
    http_status = 404
    default_message = "Даста ёфт нашуд."


class TeamMemberDuplicate(AppError):
    code = ErrorCode.TEAM_MEMBER_DUPLICATE
    http_status = 409
    default_message = "Корманд аллакай узви фаъоли ин даста аст."


class AssignmentInvalid(AppError):
    code = ErrorCode.ASSIGNMENT_INVALID
    http_status = 422
    default_message = "Таъинот нодуруст аст."


class AssignmentOverlap(AppError):
    code = ErrorCode.ASSIGNMENT_OVERLAP
    http_status = 409
    default_message = "Таъинот бо таъиноти дигар мепайвандад."


class AssignmentCapacityExceeded(AppError):
    code = ErrorCode.ASSIGNMENT_CAPACITY_EXCEEDED
    http_status = 422
    default_message = "Ҷамъи таъинот аз 100% мегузарад."


class AssignmentQualificationMissing(AppError):
    code = ErrorCode.ASSIGNMENT_QUALIFICATION_MISSING
    http_status = 422
    default_message = "Корманд тахассуси заруриро надорад."


class ShiftNotFound(AppError):
    code = ErrorCode.SHIFT_NOT_FOUND
    http_status = 404
    default_message = "Баст ёфт нашуд."


class ShiftOverlap(AppError):
    code = ErrorCode.SHIFT_OVERLAP
    http_status = 409
    default_message = "Баст бо басти дигар мепайвандад."


class AttendanceAlreadyCheckedIn(AppError):
    code = ErrorCode.ATTENDANCE_ALREADY_CHECKED_IN
    http_status = 409
    default_message = "Корманд аллакай check-in кардааст."


class AttendanceNotCheckedIn(AppError):
    code = ErrorCode.ATTENDANCE_NOT_CHECKED_IN
    http_status = 422
    default_message = "Корманд ҳанӯз check-in накардааст."


class AttendanceAlreadyCheckedOut(AppError):
    code = ErrorCode.ATTENDANCE_ALREADY_CHECKED_OUT
    http_status = 409
    default_message = "Корманд аллакай check-out кардааст."


class AttendanceTimeInvalid(AppError):
    code = ErrorCode.ATTENDANCE_TIME_INVALID
    http_status = 422
    default_message = "Вақти ҳозирӣ нодуруст аст."


class TimesheetNotFound(AppError):
    code = ErrorCode.TIMESHEET_NOT_FOUND
    http_status = 404
    default_message = "Varaqaи корвақт ёфт нашуд."


class TimesheetAlreadyLocked(AppError):
    code = ErrorCode.TIMESHEET_ALREADY_LOCKED
    http_status = 422
    default_message = "Varaqaи корвақт қулф шудааст."


class TimesheetOverlap(AppError):
    code = ErrorCode.TIMESHEET_OVERLAP
    http_status = 409
    default_message = "Сатрҳои корвақт мепайванданд."


class OvertimeInvalid(AppError):
    code = ErrorCode.OVERTIME_INVALID
    http_status = 422
    default_message = "Дархости изофакорӣ нодуруст аст."


class LeaveOverlap(AppError):
    code = ErrorCode.LEAVE_OVERLAP
    http_status = 409
    default_message = "Рухсатӣ бо рухсатии дигар мепайвандад."


class LeaveTransitionInvalid(AppError):
    code = ErrorCode.LEAVE_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати рухсатӣ нодуруст аст."


class WorkerDocumentExpired(AppError):
    code = ErrorCode.WORKER_DOCUMENT_EXPIRED
    http_status = 422
    default_message = "Мӯҳлати ҳуҷҷати корманд гузаштааст."


class SiteAccessDenied(AppError):
    code = ErrorCode.SITE_ACCESS_DENIED
    http_status = 422
    default_message = "Дастрасӣ ба объект манъ аст."


# --- Phase 9: customer portal ------------------------------------------------
# Ҳар код синфи худро дорад — сервисҳо ҳеҷ гоҳ ``AppError(code=...)``-и
# «хоми» намесозанд, вагарна статуси HTTP аз ЯК ҷо идора намешавад. Статусҳо
# аз ``DEFAULT_HTTP_STATUS`` меоянд; ин ҷо онҳо ошкоро такрор мешаванд, то
# хондани файл фарқи 403/404/409/422-ро дар як нигоҳ нишон диҳад (ҳамон
# услуби блокҳои Phase 5–8).


class CustomerNotFound(AppError):
    code = ErrorCode.CUSTOMER_NOT_FOUND
    http_status = 404
    default_message = "Муштарӣ ёфт нашуд."


class CustomerPortalDisabled(AppError):
    code = ErrorCode.CUSTOMER_PORTAL_DISABLED
    http_status = 403
    default_message = "Дастрасии портал барои ин муштарӣ хомӯш карда шудааст."


class CustomerInvitationInvalid(AppError):
    code = ErrorCode.CUSTOMER_INVITATION_INVALID
    http_status = 400
    default_message = "Даъватномаи муштарӣ нодуруст аст."


class CustomerInvitationExpired(AppError):
    code = ErrorCode.CUSTOMER_INVITATION_EXPIRED
    http_status = 410
    default_message = "Мӯҳлати даъватномаи муштарӣ гузаштааст."


class CustomerPropertyNotFound(AppError):
    code = ErrorCode.CUSTOMER_PROPERTY_NOT_FOUND
    http_status = 404
    default_message = "Объекти муштарӣ ёфт нашуд."


class CustomerPropertyAccessDenied(AppError):
    code = ErrorCode.CUSTOMER_PROPERTY_ACCESS_DENIED
    http_status = 403
    default_message = "Ин объект ба шумо тааллуқ надорад."


class CustomerContractNotFound(AppError):
    code = ErrorCode.CUSTOMER_CONTRACT_NOT_FOUND
    http_status = 404
    default_message = "Шартномаи муштарӣ ёфт нашуд."


class CustomerContractNotAvailable(AppError):
    code = ErrorCode.CUSTOMER_CONTRACT_NOT_AVAILABLE
    http_status = 422
    default_message = "Шартнома ҳанӯз ба портал дастрас нест."


class InstallmentPlanNotFound(AppError):
    code = ErrorCode.INSTALLMENT_PLAN_NOT_FOUND
    http_status = 404
    default_message = "Нақшаи қистҳо ёфт нашуд."


class InstallmentScheduleInvalid(AppError):
    code = ErrorCode.INSTALLMENT_SCHEDULE_INVALID
    http_status = 422
    default_message = "Ҷадвали қистҳо нодуруст аст."


class InstallmentAlreadyPaid(AppError):
    code = ErrorCode.INSTALLMENT_ALREADY_PAID
    http_status = 409
    default_message = "Қист аллакай пурра пардохт шудааст."


class InstallmentOverpayment(AppError):
    code = ErrorCode.INSTALLMENT_OVERPAYMENT
    http_status = 422
    default_message = "Пардохт аз маблағи боқимондаи қист зиёд аст."


class CustomerPaymentNotFound(AppError):
    code = ErrorCode.CUSTOMER_PAYMENT_NOT_FOUND
    http_status = 404
    default_message = "Пардохти муштарӣ ёфт нашуд."


class CustomerPaymentInvalid(AppError):
    code = ErrorCode.CUSTOMER_PAYMENT_INVALID
    http_status = 422
    default_message = "Пардохти муштарӣ нодуруст аст."


class CustomerPaymentAlreadyReversed(AppError):
    code = ErrorCode.CUSTOMER_PAYMENT_ALREADY_REVERSED
    http_status = 409
    default_message = "Пардохт аллакай бекор карда шудааст."


class PaymentProofInvalid(AppError):
    code = ErrorCode.PAYMENT_PROOF_INVALID
    http_status = 422
    default_message = "Далели пардохт нодуруст ё нохоно аст."


class CustomerDocumentNotFound(AppError):
    code = ErrorCode.CUSTOMER_DOCUMENT_NOT_FOUND
    http_status = 404
    default_message = "Ҳуҷҷати муштарӣ ёфт нашуд."


class CustomerRequestNotFound(AppError):
    code = ErrorCode.CUSTOMER_REQUEST_NOT_FOUND
    http_status = 404
    default_message = "Дархости муштарӣ ёфт нашуд."


class CustomerRequestTransitionInvalid(AppError):
    code = ErrorCode.CUSTOMER_REQUEST_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати дархост иҷозат дода намешавад."


class HandoverNotReady(AppError):
    code = ErrorCode.HANDOVER_NOT_READY
    http_status = 422
    default_message = "Объект ба супоридан омода нест."


class HandoverNotFound(AppError):
    code = ErrorCode.HANDOVER_NOT_FOUND
    http_status = 404
    default_message = "Санади супоридан ёфт нашуд."


class HandoverTransitionInvalid(AppError):
    code = ErrorCode.HANDOVER_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати супоридан иҷозат дода намешавад."


class WarrantyExpired(AppError):
    code = ErrorCode.WARRANTY_EXPIRED
    http_status = 422
    default_message = "Мӯҳлати кафолат гузаштааст."


class WarrantyRequestInvalid(AppError):
    code = ErrorCode.WARRANTY_REQUEST_INVALID
    http_status = 422
    default_message = "Дархости кафолат нодуруст аст."


class CustomerWrongTenant(AppError):
    code = ErrorCode.CUSTOMER_WRONG_TENANT
    http_status = 403
    default_message = "Объект ба ширкати дигар тааллуқ дорад."


class CustomerStaleVersion(AppError):
    code = ErrorCode.CUSTOMER_STALE_VERSION
    http_status = 409
    default_message = "Версияи сатр кӯҳна аст — маълумотро аз нав хонед."


class CustomerAccessDenied(AppError):
    code = ErrorCode.CUSTOMER_ACCESS_DENIED
    http_status = 403
    default_message = "Ин бахш барои узвияти шумо дастрас нест."


class CustomerAlreadyActive(AppError):
    code = ErrorCode.CUSTOMER_ALREADY_ACTIVE
    http_status = 409
    default_message = "Муштарӣ аллакай дастрасии фаъоли портал дорад."


class CustomerPlanNotEditable(AppError):
    code = ErrorCode.CUSTOMER_PLAN_NOT_EDITABLE
    http_status = 422
    default_message = "Нақшаи қистҳо дигар таҳрир намешавад."


class CustomerProgressNotPublished(AppError):
    code = ErrorCode.CUSTOMER_PROGRESS_NOT_PUBLISHED
    http_status = 404
    default_message = "Пешрафти сохтмон ҳанӯз нашр нашудааст."


class CustomerHandoverAlreadyAccepted(AppError):
    code = ErrorCode.CUSTOMER_HANDOVER_ALREADY_ACCEPTED
    http_status = 409
    default_message = "Санади супоридан аллакай қабул шудааст."


class CustomerRequestRateLimited(AppError):
    code = ErrorCode.CUSTOMER_REQUEST_RATE_LIMITED
    http_status = 429
    default_message = "Шумо аз ҳадди дархостҳо гузаштед — каме баъдтар кӯшиш кунед."


# =============================================================================
# Phase 10: executive control center
# =============================================================================
# Ҳар коди §109 синфи худро дорад, то ҳеҷ сервис ``AppError``-и хом насозад —
# коди хом на статуси дуруст мегирад ва на дар реестр намоён мешавад.


class ExecutiveAccessDenied(AppError):
    code = ErrorCode.EXECUTIVE_ACCESS_DENIED
    http_status = 403
    default_message = "Маркази назорати роҳбарият барои шумо дастрас нест."


class ExecutiveProjectNotFound(AppError):
    code = ErrorCode.EXECUTIVE_PROJECT_NOT_FOUND
    http_status = 404
    default_message = "Лоиҳа ёфт нашуд."


class ExecutivePortfolioNotFound(AppError):
    code = ErrorCode.EXECUTIVE_PORTFOLIO_NOT_FOUND
    http_status = 404
    default_message = "Портфели лоиҳаҳо ёфт нашуд."


class KPINotFound(AppError):
    code = ErrorCode.KPI_NOT_FOUND
    http_status = 404
    default_message = "Чунин KPI дар реестр вуҷуд надорад."


class KPITargetInvalid(AppError):
    code = ErrorCode.KPI_TARGET_INVALID
    http_status = 422
    default_message = "Ҳадафи KPI нодуруст аст."


class PortfolioMembershipInvalid(AppError):
    code = ErrorCode.PORTFOLIO_MEMBERSHIP_INVALID
    http_status = 422
    default_message = "Таркиби портфел нодуруст аст."


class RiskNotFound(AppError):
    code = ErrorCode.RISK_NOT_FOUND
    http_status = 404
    default_message = "Сатри хатар ёфт нашуд."


class RiskTransitionInvalid(AppError):
    code = ErrorCode.RISK_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати хатар иҷозат дода намешавад."


class RiskAssessmentInvalid(AppError):
    code = ErrorCode.RISK_ASSESSMENT_INVALID
    http_status = 422
    default_message = "Баҳогузории хатар нодуруст аст."


class AlertNotFound(AppError):
    code = ErrorCode.ALERT_NOT_FOUND
    http_status = 404
    default_message = "Огоҳӣ ёфт нашуд."


class AlertTransitionInvalid(AppError):
    code = ErrorCode.ALERT_TRANSITION_INVALID
    http_status = 422
    default_message = "Гузариши ҳолати огоҳӣ иҷозат дода намешавад."


class AlertAlreadyResolved(AppError):
    code = ErrorCode.ALERT_ALREADY_RESOLVED
    http_status = 409
    default_message = "Огоҳӣ аллакай ҳал шудааст."


class ExecutiveDateRangeInvalid(AppError):
    code = ErrorCode.EXECUTIVE_DATE_RANGE_INVALID
    http_status = 422
    default_message = "Давраи дархостшуда нодуруст аст."


class ExecutiveWrongTenant(AppError):
    code = ErrorCode.EXECUTIVE_WRONG_TENANT
    http_status = 403
    default_message = "Объект ба ширкати дигар тааллуқ дорад."


class ExecutiveStaleVersion(AppError):
    code = ErrorCode.EXECUTIVE_STALE_VERSION
    http_status = 409
    default_message = "Версияи сатр кӯҳна аст — маълумотро аз нав хонед."


class ExecutiveSnapshotNotFound(AppError):
    code = ErrorCode.EXECUTIVE_SNAPSHOT_NOT_FOUND
    http_status = 404
    default_message = "Снапшоти ҳисоботӣ ёфт нашуд."


class ExecutiveSavedViewNotFound(AppError):
    code = ErrorCode.EXECUTIVE_SAVED_VIEW_NOT_FOUND
    http_status = 404
    default_message = "Намуди нигоҳдошташуда ёфт нашуд."


# =============================================================================
# Phase 11: платформаи SaaS (план, обуна, ҳудуд, истифода)
# =============================================================================
# Ҳар коди Phase 11 синфи худро дорад, то ҳеҷ сервис ``AppError``-и хом
# насозад — коди хом на статуси дуруст мегирад ва на дар реестр намоён мешавад.


class PlanNotFound(AppError):
    code = ErrorCode.PLAN_NOT_FOUND
    http_status = 404
    default_message = "План ёфт нашуд."


class PlanLimitReached(AppError):
    """Ҳадди план пур шуд.

    ``details`` ҲАМЕША сохти ягона дорад, то UI як компоненти upgrade дошта
    бошад: ``{"resource": ..., "current": ..., "limit": ..., "upgrade_required": true}``.
    Онро ``services_entitlements.require_capacity`` пур мекунад.
    """

    code = ErrorCode.PLAN_LIMIT_REACHED
    http_status = 409
    default_message = "Ҳадди плани ҷорӣ пур шудааст."


class FeatureNotAvailable(AppError):
    code = ErrorCode.FEATURE_NOT_AVAILABLE
    http_status = 403
    default_message = "Ин имконият дар плани ҷории шумо фаъол нест."


class SubscriptionRequired(AppError):
    code = ErrorCode.SUBSCRIPTION_REQUIRED
    http_status = 403
    default_message = "Барои ин амал обунаи фаъол лозим аст."


class SubscriptionExpired(AppError):
    code = ErrorCode.SUBSCRIPTION_EXPIRED
    http_status = 403
    default_message = "Мӯҳлати обунаи шумо гузаштааст."


class SubscriptionNotFound(AppError):
    code = ErrorCode.SUBSCRIPTION_NOT_FOUND
    http_status = 404
    default_message = "Обуна ёфт нашуд."


class TrialExpired(AppError):
    code = ErrorCode.TRIAL_EXPIRED
    http_status = 403
    default_message = "Мӯҳлати санҷишӣ ба охир расид — планро интихоб кунед."


class InvalidPlanChange(AppError):
    code = ErrorCode.INVALID_PLAN_CHANGE
    http_status = 422
    default_message = "Гузариши план иҷозат дода намешавад."


class DowngradeUsageExceeded(AppError):
    code = ErrorCode.DOWNGRADE_USAGE_EXCEEDED
    http_status = 409
    default_message = "Истифодаи ҷорӣ аз ҳадди плани нав зиёд аст."


class UsageMetricUnknown(AppError):
    code = ErrorCode.USAGE_METRIC_UNKNOWN
    http_status = 422
    default_message = "Чунин метрикаи истифода вуҷуд надорад."


class SaasWrongTenant(AppError):
    code = ErrorCode.SAAS_WRONG_TENANT
    http_status = 403
    default_message = "Объект ба ширкати дигар тааллуқ дорад."


class SaasStaleVersion(AppError):
    code = ErrorCode.SAAS_STALE_VERSION
    http_status = 409
    default_message = "Версияи сатр кӯҳна аст — маълумотро аз нав хонед."


# =============================================================================
# Phase 11.2–11.3: бақайдгирии ширкат ва онбординг
# =============================================================================
# Ҳамон қоида: ҳар код синфи ХУДРО дорад. ``AppError``-и хом бо ``code=...``
# коди устувор мегирад, вале дар review намоён нест ва статусро осон гум
# мекунад — тестҳои реестр маҳз як синф ба як кодро талаб мекунанд.


class SignupEmailTaken(AppError):
    code = ErrorCode.SIGNUP_EMAIL_TAKEN
    http_status = 409
    default_message = "Ин email аллакай сабт шудааст."


class SignupSlugTaken(AppError):
    code = ErrorCode.SIGNUP_SLUG_TAKEN
    http_status = 409
    default_message = "Ин суроғаи корфазо банд аст."


class SignupPlanInvalid(AppError):
    code = ErrorCode.SIGNUP_PLAN_INVALID
    http_status = 422
    default_message = "Плани интихобшуда дастрас нест."


class EmailVerificationRequired(AppError):
    """Дарвозаи МУЛОИМ: то тасдиқи email танҳо як ҳалқа баста мемонад.

    Маҳз 403 (на 401): корбар аутентификатсия шудааст ва тамоми мизи кориаш
    кушода аст — танҳо даъвати одамони нав интизори тасдиқ аст.
    """

    code = ErrorCode.EMAIL_VERIFICATION_REQUIRED
    http_status = 403
    default_message = "Аввал email-и худро тасдиқ кунед."


class EmailVerificationInvalid(AppError):
    code = ErrorCode.EMAIL_VERIFICATION_INVALID
    http_status = 400
    default_message = "Рамзи тасдиқ нодуруст аст."


class EmailVerificationExpired(AppError):
    """410, на 400: рамз ВУҶУД ДОШТ, вале мурд — UI бояд «такрор фиристед» диҳад."""

    code = ErrorCode.EMAIL_VERIFICATION_EXPIRED
    http_status = 410
    default_message = "Мӯҳлати рамзи тасдиқ гузашт — рамзи навро дархост кунед."


class OnboardingStepInvalid(AppError):
    """Қадам шарти ВОҚЕИИ худро қонеъ намекунад (§5: бе completion-и қалбакӣ).

    ``details`` ҳамеша ``{"step": ..., "reason": ...}`` дорад, то UI сабаби
    МОШИНӢ дошта бошад ва матни тарҷумаро худаш интихоб кунад.
    """

    code = ErrorCode.ONBOARDING_STEP_INVALID
    http_status = 422
    default_message = "Шарти ин қадам ҳанӯз иҷро нашудааст."


class OnboardingAlreadyCompleted(AppError):
    code = ErrorCode.ONBOARDING_ALREADY_COMPLETED
    http_status = 409
    default_message = "Онбординг аллакай хотима ёфтааст."


# =============================================================================
# Phase 11.4–11.6: панели платформа (админи SaaS)
# =============================================================================
# Синфҳо дар ҳамин файли МУШТАРАК эълон мешаванд (на дар `apps.platform_admin`),
# зеро реестри кодҳо ягона аст ва `exception_handler` маҳз аз ҳамин ҷо
# статусро мегирад.


class PlatformAccessDenied(AppError):
    code = ErrorCode.PLATFORM_ACCESS_DENIED
    http_status = 403
    default_message = "Дастрасӣ ба панели платформа нест."


class PlatformRoleInvalid(AppError):
    code = ErrorCode.PLATFORM_ROLE_INVALID
    http_status = 422
    default_message = "Нақши платформавӣ нодуруст аст."


class PlatformMFARequired(AppError):
    code = ErrorCode.PLATFORM_MFA_REQUIRED
    http_status = 403
    default_message = "Барои панели платформа 2FA ҳатмист."


class CompanySuspensionReasonRequired(AppError):
    code = ErrorCode.COMPANY_SUSPENSION_REASON_REQUIRED
    http_status = 422
    default_message = "Сабаби боздоштани ширкат ҳатмист."


class CompanyAlreadySuspended(AppError):
    code = ErrorCode.COMPANY_ALREADY_SUSPENDED
    http_status = 409
    default_message = "Ширкат аллакай боздошта шудааст."


class CompanyNotSuspended(AppError):
    code = ErrorCode.COMPANY_NOT_SUSPENDED
    http_status = 409
    default_message = "Ширкат боздошта нашудааст."


class ImpersonationNotAllowed(AppError):
    code = ErrorCode.IMPERSONATION_NOT_ALLOWED
    http_status = 403
    default_message = "Воридшавӣ ба номи муштарӣ иҷозат дода намешавад."


class ImpersonationSessionExpired(AppError):
    code = ErrorCode.IMPERSONATION_SESSION_EXPIRED
    http_status = 401
    default_message = "Мӯҳлати сессияи impersonation гузашт."


class ImpersonationReadOnly(AppError):
    code = ErrorCode.IMPERSONATION_READ_ONLY
    http_status = 403
    default_message = "Сессияи impersonation танҳо-хониш аст."


class SupportSessionRestricted(AppError):
    code = ErrorCode.SUPPORT_SESSION_RESTRICTED
    http_status = 403
    default_message = "Сессияи дастгирӣ ин бахшро намепӯшонад."


class SupportSessionReasonRequired(AppError):
    code = ErrorCode.SUPPORT_SESSION_REASON_REQUIRED
    http_status = 422
    default_message = "Барои сессияи дастгирӣ сабаб ҳатмист."


class SupportSessionTtlInvalid(AppError):
    code = ErrorCode.SUPPORT_SESSION_TTL_INVALID
    http_status = 422
    default_message = "Мӯҳлати сессияи дастгирӣ нодуруст аст."


# =============================================================================
# Phase 11.7–11.10: биллинги ПЛАТФОРМА (BuildHub → ширкат)
# =============================================================================
# 【ЧАРО НОМИ СИНФ `Billing…` АСТ】``InvoiceNotFound``/``InvoiceAlreadyPaid``
# аллакай банданд ва ба ҳисобномаи ТАЪМИНОТЧӢ (Phase 6) тааллуқ доранд. §10
# ҷудоии пурраи биллинги платформа аз ``apps/finance``/``apps/procurement``-ро
# талаб мекунад — ҳамин ҷудоӣ дар номи синф ва дар коди устувор низ ошкор аст,
# то ҳеҷ ҷои код тасодуфан хатои домени дигарро напартояд.


class BillingProfileRequired(AppError):
    code = ErrorCode.BILLING_PROFILE_REQUIRED
    http_status = 422
    default_message = "Аввал профили ҳисобу китобро пур кунед."


class BillingInvoiceNotFound(AppError):
    code = ErrorCode.BILLING_INVOICE_NOT_FOUND
    http_status = 404
    default_message = "Ҳисобнома ёфт нашуд."


class BillingInvoiceAlreadyPaid(AppError):
    """Ҳисобномаи ``paid`` ТАҒЙИРНОПАЗИР аст — ҳуҷҷати молиявии баста."""

    code = ErrorCode.BILLING_INVOICE_ALREADY_PAID
    http_status = 409
    default_message = "Ҳисобнома аллакай пардохт шудааст ва тағйир намеёбад."


class BillingInvoiceNotPayable(AppError):
    code = ErrorCode.BILLING_INVOICE_NOT_PAYABLE
    http_status = 422
    default_message = "Ҳолати ҷории ҳисобнома пардохтро қабул намекунад."


class BillingPaymentAlreadyProcessed(AppError):
    """Replay protection: ҳамон ``external_id`` дуюмбора омад."""

    code = ErrorCode.BILLING_PAYMENT_ALREADY_PROCESSED
    http_status = 409
    default_message = "Ин пардохт аллакай коркард шудааст."


class BillingPaymentProviderUnknown(AppError):
    code = ErrorCode.BILLING_PAYMENT_PROVIDER_UNKNOWN
    http_status = 422
    default_message = "Чунин provider-и пардохт вуҷуд надорад."


class BillingWebhookSignatureInvalid(AppError):
    """400 бе ҳеҷ тафсилот — ҷавоб набояд ба фиристанда чизе омӯзонад."""

    code = ErrorCode.BILLING_WEBHOOK_SIGNATURE_INVALID
    http_status = 400
    default_message = "Имзои webhook тасдиқ нашуд."


# =============================================================================
# Phase 11.18 / 11.32: идораи планҳо ва аналитикаи истифода
# =============================================================================
# Ҳамон қоидаи блокҳои боло: ҳар код синфи ХУДРО дорад ва статуси он аз
# ``DEFAULT_HTTP_STATUS`` меояд, на аз рақами дастнависи ин ҷо.


class PlanFeatureUnknown(AppError):
    """Калиди ``entitlements``/``limits``-и план дар реестри КОД нест.

    ``details`` ҳамеша сохти ягона дорад, то панели платформа битавонад
    маҳз калиди айбдорро нишон диҳад ва рӯйхати иҷозатшударо пешниҳод кунад::

        {"field": "entitlements", "unknown": ["crm_pro"], "known": [...]}

    Ин 422 аст, на 400: JSON шаклан дуруст аст ва мушкил дар МАЗМУН аст —
    ниг. шарҳи код дар ``apps/common/api/errors.py``.
    """

    code = ErrorCode.PLAN_FEATURE_UNKNOWN
    http_status = 422
    default_message = "Калиди ношиноси план — он дар реестри код нест."


class UsageWindowInvalid(AppError):
    """``?window=`` берун аз рӯйхати эътирофшуда (``30d``/``90d``/``12m``)."""

    code = ErrorCode.USAGE_WINDOW_INVALID
    http_status = 422
    default_message = "Тирезаи дархостшудаи таърихи истифода эътироф намешавад."


# =============================================================================
# Phase 12: интегратсияҳо ва API-и берунӣ
# =============================================================================
# Ҳамон қоидаи блокҳои боло: ҳар код синфи ХУДРО дорад ва статуси он аз
# ``DEFAULT_HTTP_STATUS`` меояд, на аз рақами дастнависи ин ҷо.
#
# 【ЧАРО СЕ СИНФИ ҶУДО БАРОИ 401】``ApiKeyInvalid``/``ApiKeyRevoked``/
# ``ApiKeyExpired`` як статус доранд, вале ду рафтори ГУНОГУНИ мизоҷро
# ифода мекунанд: «калид умуман нест» хатои ТАНЗИМОТ аст (одам бояд дахолат
# кунад), «бекор шуд»/«мӯҳлат гузашт» бошад ҳодисаи МУНТАЗИРАИ давраи ҳаёти
# калид аст, ки интегратсия метавонад худаш бо ротатсия ҳал кунад. Бо як коди
# умумӣ ҳар ду ба ҳамон ҳалқаи бефоидаи retry мерасиданд.


class ApiKeyNotFound(AppError):
    code = ErrorCode.API_KEY_NOT_FOUND
    http_status = 404
    default_message = "Калиди API ёфт нашуд."


class ApiKeyInvalid(AppError):
    """Сарлавҳа ба ҳеҷ калиди зинда рост намеояд.

    Паём ҚАСДАН бемазмун аст ва ``details`` надорад: ҷавоб набояд ба
    фиристанда бигӯяд, ки префикс мавҷуд буд ё не — вагарна он ба оракули
    санҷиши мавҷудияти калид табдил меёфт.
    """

    code = ErrorCode.API_KEY_INVALID
    http_status = 401
    default_message = "Калиди API нодуруст аст."


class ApiKeyExpired(AppError):
    code = ErrorCode.API_KEY_EXPIRED
    http_status = 401
    default_message = "Мӯҳлати калиди API гузаштааст."


class ApiKeyRevoked(AppError):
    code = ErrorCode.API_KEY_REVOKED
    http_status = 401
    default_message = "Калиди API бекор карда шудааст."


class ApiScopeDenied(AppError):
    """``details`` ҳамеша сохти ягона дорад::

        {"required_scopes": [...], "scopes": [...]}

    Рӯйхати ЗАРУРӢ ошкоро дода мешавад (ин сирр нест — он дар ҳуҷҷати оммавӣ
    ҳам ҳаст), то соҳиби интегратсия фавран бидонад, ки калиди навро бо кадом
    доира созад.
    """

    code = ErrorCode.API_SCOPE_DENIED
    http_status = 403
    default_message = "Доираи калиди API ин амалро намепӯшонад."


class ApiScopeUnknown(AppError):
    """``details``: ``{"field": "scopes", "unknown": [...], "known": [...]}``."""

    code = ErrorCode.API_SCOPE_UNKNOWN
    http_status = 422
    default_message = "Доираи ношиноси API — он дар реестри код нест."


class ApiRateLimitExceeded(AppError):
    """Ҳадди ФУРӮХТАШУДАи ``api_requests_month`` пур шуд.

    Аз ``rate_limited``-и умумӣ ҶУДОСТ — ниг. шарҳи статусҳо дар
    ``apps/common/api/errors.py``. ``details`` сохти ҳамон
    ``{resource, current, limit, upgrade_required}``-и ҳудудҳои планро
    такрор мекунад, то UI ҳамон саҳифаи upgrade-ро нишон диҳад.
    """

    code = ErrorCode.API_RATE_LIMIT_EXCEEDED
    http_status = 429
    default_message = "Ҳадди моҳонаи дархостҳои API пур шуд."


class IntegrationNotFound(AppError):
    code = ErrorCode.INTEGRATION_NOT_FOUND
    http_status = 404
    default_message = "Интегратсия ёфт нашуд."


class IntegrationDisabled(AppError):
    code = ErrorCode.INTEGRATION_DISABLED
    http_status = 422
    default_message = "Интегратсия хомӯш карда шудааст."


class IntegrationWrongTenant(AppError):
    code = ErrorCode.INTEGRATION_WRONG_TENANT
    http_status = 403
    default_message = "Объекти интегратсия ба ширкати дигар тааллуқ дорад."


class IntegrationStaleVersion(AppError):
    code = ErrorCode.INTEGRATION_STALE_VERSION
    http_status = 409
    default_message = "Сатр аз ҷониби корбари дигар тағйир ёфтааст."


# --- Phase 12 W1-B: муҳаррики webhook-и БЕРУНшаванда -------------------------
# 【ЧАРО ``WebhookUrlForbidden`` ҲАМЕША ``details.reason`` ДОРАД】
# Ин ягона хатоест, ки соҳиби интегратсия онро дар лаҳзаи танзим мебинад ва
# бидуни сабаб он ба «URL-и ман чаро кор намекунад?»-и абадӣ табдил меёфт.
# ``reason`` луғати МАҲДУД аст (``ssrf.ForbidReason``) — фронт метавонад ба ҳар
# сабаб матни худро гузорад, ва он ҳеҷ гоҳ IP-и ҳалшударо ошкор намекунад:
# ҷавоб набояд ба сканери шабакаи дохилӣ табдил ёбад.


class WebhookNotFound(AppError):
    code = ErrorCode.WEBHOOK_NOT_FOUND
    http_status = 404
    default_message = "Webhook ёфт нашуд."


class WebhookUrlForbidden(AppError):
    """``details``: ``{"field": "url", "reason": "<ForbidReason>"}``."""

    code = ErrorCode.WEBHOOK_URL_FORBIDDEN
    http_status = 422
    default_message = "Ин суроға барои webhook иҷозат дода намешавад."


class WebhookEventUnknown(AppError):
    """``details``: ``{"field": "events", "unknown": [...]}``.

    Рӯйхати ПУРРАИ 136 рӯйдод ба ``details`` НАМЕРАВАД (он ҷавобро чанд
    килобайт мекард); мизоҷ каталогро аз ``GET /integrations/events/` мегирад.
    """

    code = ErrorCode.WEBHOOK_EVENT_UNKNOWN
    http_status = 422
    default_message = "Коди рӯйдод дар каталог нест."


class WebhookDisabled(AppError):
    code = ErrorCode.WEBHOOK_DISABLED
    http_status = 422
    default_message = "Webhook хомӯш карда шудааст."


class WebhookDeliveryNotFound(AppError):
    code = ErrorCode.WEBHOOK_DELIVERY_NOT_FOUND
    http_status = 404
    default_message = "Сатри таҳвил ёфт нашуд."


class WebhookReplayNotAllowed(AppError):
    """``details.reason``: ``pending``/``delivering``/``endpoint_disabled``."""

    code = ErrorCode.WEBHOOK_REPLAY_NOT_ALLOWED
    http_status = 422
    default_message = "Ин таҳвил такрор карда намешавад."


class WebhookSecretRotationFailed(AppError):
    code = ErrorCode.WEBHOOK_SECRET_ROTATION_FAILED
    http_status = 500
    default_message = "Ротатсияи сирри webhook иҷро нашуд."


# --- Phase 13: маркази ҳуҷҷат ва тасдиқ --------------------------------------
# 【ЧАРО ҲАР ХАТО ``details``-и ХУДРО ДОРАД】
# Ин домен ФЕДЕРАТСИЯ аст: як ҷавоб метавонад аз 20 модели гуногун сатр дошта
# бошад. Бе ``details.kind``/``details.required_permission`` мизоҷ намедонист,
# КАДОМ навъ рад шуд ва кадом иҷозатро аз маъмур пурсад — «дастрасӣ нест»-и
# луч дар маркази ҳуҷҷат маънои амалӣ надорад.


class DocumentKindUnknown(AppError):
    """``details``: ``{"field": "kind", "kind": "...", "known": [...]}``."""

    code = ErrorCode.DOCUMENT_KIND_UNKNOWN
    http_status = 422
    default_message = "Навъи ҳуҷҷат дар реестр нест."


class DocumentNotFound(AppError):
    code = ErrorCode.DOCUMENT_NOT_FOUND
    http_status = 404
    default_message = "Ҳуҷҷат ёфт нашуд."


class DocumentAccessDenied(AppError):
    """``details``: ``{"kind": "...", "required_permission": "..."}``.

    Иҷозати зарурӣ ошкоро гуфта мешавад — он сирр нест (реестри иҷозатҳо ба ҳар
    корбар аз ``GET /permissions/`` дастрас аст) ва бе он корбар намедонист аз
    маъмур чиро пурсад.
    """

    code = ErrorCode.DOCUMENT_ACCESS_DENIED
    http_status = 403
    default_message = "Ба ин навъи ҳуҷҷат дастрасӣ нест."


class DocumentIndexStale(AppError):
    """``details``: ``{"kind": "...", "object_id": "..."}`` — номзади reindex."""

    code = ErrorCode.DOCUMENT_INDEX_STALE
    http_status = 409
    default_message = "Сатри индекс аз ҳуҷҷати аслӣ ақиб мондааст."


class ApprovalDelegationInvalid(AppError):
    """``details.reason``: ``self``/``dates``/``scope``/``inactive``."""

    code = ErrorCode.APPROVAL_DELEGATION_INVALID
    http_status = 422
    default_message = "Делегатсияи тасдиқ қабул намешавад."


class ApprovalDelegationCycle(AppError):
    """``details.chain``: занҷири ID-ҳо, ки ҳалқаро нишон медиҳад."""

    code = ErrorCode.APPROVAL_DELEGATION_CYCLE
    http_status = 422
    default_message = "Занҷири делегатсия ҳалқа месозад."


class ApprovalNotPending(AppError):
    """``details``: ``{"status": "<ҳолати ҷорӣ>"}``."""

    code = ErrorCode.APPROVAL_NOT_PENDING
    http_status = 422
    default_message = "Қадами тасдиқ дар ҳолати интизорӣ нест."


class ApprovalSelfDecision(AppError):
    code = ErrorCode.APPROVAL_SELF_DECISION
    http_status = 403
    default_message = "Муаллиф ҳуҷҷати худро тасдиқ карда наметавонад."


# --- Phase 14: маркази иртибот -----------------------------------------------
# 【ЧАРО ҲАР ХАТО ``details``-и ХУДРО ДОРАД】
# Фиристодани паём амали БЕБОЗГАШТ аст ва «нашуд»-и луч ба фиристанда ҳеҷ
# кӯмак намекунад: ӯ бояд бидонад, оё бояд канали дигарро интихоб кунад
# (``available``), розигӣ пурсад, каме сабр кунад (``retry_after``) ё партияро
# ҷудо кунад (``limit``). Бе ин майдонҳо UI маҷбур мешуд матни худсохт
# нависад — маҳз он чизе, ки реестри кодҳо барои пешгирии он вуҷуд дорад.


class MessageNotFound(AppError):
    code = ErrorCode.MESSAGE_NOT_FOUND
    http_status = 404
    default_message = "Паём ёфт нашуд."


class MessageChannelUnavailable(AppError):
    """``details``: ``{"channel": "sms", "available": ["in_app"], "is_demo": true}``.

    ``is_demo`` ошкоро дода мешавад: он ба маъмур мегӯяд, ки канал НЕ хароб
    шудааст, балки дар ин насб умуман танзим нашудааст — ду ҳолати тамоман
    гуногун бо ду роҳи ҳалли гуногун.
    """

    code = ErrorCode.MESSAGE_CHANNEL_UNAVAILABLE
    http_status = 422
    default_message = "Ин канал дар ин насб кор намекунад."


class MessageConsentRequired(AppError):
    """``details``: ``{"category": "marketing", "channel": "email"}``.

    Худи суроға/телефон дар ``details`` ҲЕҶ ГОҲ намеояд: ҷавоби хато ба log ва
    ба Sentry меравад ва он ҷо ҷои PII нест.
    """

    code = ErrorCode.MESSAGE_CONSENT_REQUIRED
    http_status = 403
    default_message = "Гиранда розигӣ надодааст."


class MessageQuietHours(AppError):
    """``details``: ``{"retry_after": "<ISO-8601>"}`` — лаҳзаи иҷозат."""

    code = ErrorCode.MESSAGE_QUIET_HOURS
    http_status = 422
    default_message = "Ҳозир соатҳои хомӯшии гиранда аст."


class MessageBulkLimitExceeded(AppError):
    """``details``: ``{"limit": 500, "requested": 4200}``."""

    code = ErrorCode.MESSAGE_BULK_LIMIT_EXCEEDED
    http_status = 422
    default_message = "Шумораи гирандагон аз ҳад зиёд аст."


class TemplateNotFound(AppError):
    """``details``: ``{"template_code": "...", "known": [...]}``."""

    code = ErrorCode.TEMPLATE_NOT_FOUND
    http_status = 404
    default_message = "Қолаби паём ёфт нашуд."


class TemplateRenderFailed(AppError):
    """``details``: ``{"template_code": "...", "reason": "..."}``.

    ``reason`` коди МАШИНӢ аст, на матни истисно: паёми истисно метавонад
    қимати контекстро айнан такрор кунад ва он қимат маълумоти муштарӣ аст.
    """

    code = ErrorCode.TEMPLATE_RENDER_FAILED
    http_status = 422
    default_message = "Қолаб render нашуд."


class AutomationNotFound(AppError):
    code = ErrorCode.AUTOMATION_NOT_FOUND
    http_status = 404
    default_message = "Қоидаи автоматизатсия ёфт нашуд."


class AutomationInvalidTrigger(AppError):
    """``details``: ``{"trigger": "...", "known": [...]}`` — ҳамон қарордоди
    ``webhook_event_unknown``: рӯйхати эътирофшуда ҳамроҳи хато меояд, то мизоҷ
    маҷбур нашавад онро аз ҳуҷҷат ҷустуҷӯ кунад."""

    code = ErrorCode.AUTOMATION_INVALID_TRIGGER
    http_status = 422
    default_message = "Триггери автоматизатсия эътироф намешавад."


# --- Phase 17: provider-и воқеии пардохт ------------------------------------
#
# 【ЧАРО ҲЕҶ ЯКЕ АЗ ИНҲО ТАФСИЛОТИ PROVIDER-РО НАМЕБАРАД】
# `billing_providers` қоидаро ошкоро мегузорад: ҳеҷ сирр ва ҳеҷ сохтори берунӣ
# ба ҷавоб намеравад. Коди хатои Stripe, паёми он ва ID-и дохилӣ дар журнали
# сервер мемонанд; мизоҷ танҳо ҚАРОРи худро мегирад.


class BillingProviderUnavailable(AppError):
    """503 — ягона ҳолати биллинг, ки такрор дар он МАЪНО дорад.

    Provider ҷавоб надод ё timeout дод. Дархост дуруст буд ва ҳолати ҳисоб
    тағйир НАЁФТ, бинобар ин мизоҷ метавонад бехатар такрор кунад. Маҳз барои
    ҳамин он аз `BillingProviderRejected` ҷудост.
    """

    code = ErrorCode.BILLING_PROVIDER_UNAVAILABLE
    http_status = 503
    default_message = "Хидмати пардохт ҳоло дастрас нест. Каме баъдтар такрор кунед."


class BillingProviderRejected(AppError):
    """409 — provider амалро ОШКОРО рад кард.

    Такрори ҳамон дархост ҳамон ҷавобро медиҳад, пас 503 дурӯғ мебуд: корбар
    бояд чизеро ИВАЗ кунад (корти дигар, маблағи дигар).
    """

    code = ErrorCode.BILLING_PROVIDER_REJECTED
    http_status = 409
    default_message = "Хидмати пардохт ин амалро рад кард."


class BillingPaymentNotRefundable(AppError):
    """422 — ҳолати пардохт баргардониданро намегузорад.

    Масалан пардохти аллакай баргардонидашуда ё ҳанӯз тасдиқнашуда. UI бояд
    тугмаро умуман нишон надиҳад; ин код ҳимояи дуюм аст.
    """

    code = ErrorCode.BILLING_PAYMENT_NOT_REFUNDABLE
    http_status = 422
    default_message = "Ин пардохт баргардонида намешавад."


class BillingProviderCurrencyUnsupported(AppError):
    """422 — асъори ҳисобнома дар ин provider вуҷуд надорад.

    ``details``: ``{"currency": "...", "supported": [...]}`` — ҳамон қарордоди
    ``billing_payment_provider_unknown``: рӯйхати эътирофшуда ҳамроҳи хато
    меояд, то мизоҷ онро аз ҳуҷҷат ҷустуҷӯ накунад.
    """

    code = ErrorCode.BILLING_PROVIDER_CURRENCY_UNSUPPORTED
    http_status = 422
    default_message = "Ин асъор аз ҷониби хидмати пардохт дастгирӣ намешавад."


# --- W2-B: ҳимояи давраи ҳаёти файл ------------------------------------------
class FileInUse(AppError):
    """409 — файл ҳанӯз аз ҷониби объекти домен истифода мешавад.

    ``FileObject`` ҳеҷ гоҳ ҶИСМОНӢ ҳазф намешавад — ``delete_file`` танҳо
    ``soft_delete`` мекунад ва БАЙТро аз анбор мебарорад. Аз ин рӯ ``PROTECT``
    ҳеҷ гоҳ шӯр намезанад ва ``SET_NULL`` ҳеҷ гоҳ кор намекунад: FK зинда
    мемонад ва ба байти НЕСТ ишора мекунад. Ин ягона дарвозаест, ки чунин
    пайванди овезонро пеш аз сохта шудан манъ мекунад.

    ``details``: ``{"references": ["app.Model.field", ...]}`` — то корбар
    бидонад, ки маҳз КАДОМ ҷойро аввал бояд тоза кунад.
    """

    code = ErrorCode.FILE_IN_USE
    http_status = 409
    default_message = "Файл ҳанӯз истифода мешавад — аввал пайванди онро бардоред."


# --- W2-D: дарвозаи асъори пардохт -------------------------------------------
class BillingCurrencyMismatch(AppError):
    """422 — асъори пардохт ба асъори ҳисобнома баробар нест.

    ``recalculate_invoice_paid`` ``Sum("amount")``-и хом мегирад ва рақами
    ``Decimal`` асъор НАДОРАД: пардохти ``245.00 USD`` ва ``245.00 EUR`` дар он
    ҷамъ ба ``490.00`` табдил мешуданд ва ҳисобномаи ``490.00 TJS``-ро
    ПАРДОХТШУДА эълон мекарданд. Сарҳади ягонае, ки ин ҳолатро пеш аз навиштани
    сатр мегирад, ҳамин ҷост — ``create_invoice`` ва ``upsert_profile`` танҳо
    роҳи ҲУҶҶАТро мебанданд, на роҳи ПАРДОХТро.

    ``details``: ``{"invoice_currency": ..., "payment_currency": ...,
    "supported": [...]}`` — ҳамон қарордоди ``billing_payment_provider_unknown``:
    рӯйхати эътирофшуда ҳамроҳи хато меояд.
    """

    code = ErrorCode.BILLING_CURRENCY_MISMATCH
    http_status = 422
    default_message = "Асъори пардохт ба асъори ҳисобнома мувофиқ нест."


# --- W2-C: дарвозаи пардохти давраи ҳаёти обуна ------------------------------
class SubscriptionUnpaidInvoices(AppError):
    """409 — барқарорсозӣ бо ҳисобномаи пардохтнашуда манъ аст.

    *** ЧАРО ИН ДАРВОЗА ЛОЗИМ ШУД ***

    ``reactivate`` то ин ислоҳ давраи ҳисобро аз НАВ мебаст
    (``now``/``now + 30d``). Ҳалқаи ``cancel`` → ``reactivate``, ки ҳар 29 рӯз
    такрор мешуд, ``current_period_end``-ро ҲАМЕША дар оянда нигоҳ медошт —
    яъне ``generate_recurring_invoices`` ҳеҷ гоҳ ба шарти худ намерасид ва
    муштарӣ АБАДӢ ройгон кор мекард. Дарвозаи ҳисобномаи кушода ҳамин ҳалқаро
    дар қадами аввал мебандад.

    ``details``: ``{"count": N, "invoices": ["BINV-…", …], "status": "…"}``.
    """

    code = ErrorCode.SUBSCRIPTION_UNPAID_INVOICES
    http_status = 409
    default_message = "Аввал ҳисобномаҳои пардохтнашударо пардохт кунед."


class SubscriptionPaymentRequired(AppError):
    """409 — ``suspended`` → ``active`` танҳо аз роҳи пардохти ВОҚЕӢ мегузарад.

    Ширкате, ки барои напардохтан тавассути занҷири ``past_due →
    grace_period → suspended`` хомӯш шудааст, набояд бо ЯК даъвати
    ``reactivate`` худашро барқарор кунад — вагарна тамоми механизми
    маҷбуркунии пардохт бемаъно мешавад. Роҳи ягона
    ``services_billing.record_payment`` аст, ки ҳисобномаро воқеан мепӯшад.

    ``details``: ``{"status": "suspended"}``.
    """

    code = ErrorCode.SUBSCRIPTION_PAYMENT_REQUIRED
    http_status = 409
    default_message = "Обунаи боздошташуда танҳо пас аз пардохти воқеӣ барқарор мешавад."
