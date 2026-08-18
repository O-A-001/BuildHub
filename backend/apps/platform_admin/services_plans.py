"""Идораи КАТАЛОГИ планҳо аз панели платформа (Phase 11.18).

*** ЧАРО ИН СЕРВИС ДАР ``platform_admin`` АСТ, НА ДАР ``subscriptions`` ***

``apps/subscriptions`` соҳиби МОДЕЛи ``Plan`` аст ва он ҷо ҳамаи хониши
tenant-ӣ зиндагӣ мекунад (каталоги оммавӣ, entitlement engine). Вале НАВИШТАНИ
план амали ПЛАТФОРМА аст: онро ҳеҷ муштарӣ иҷро карда наметавонад, он
``platform.plan_manage`` талаб мекунад ва ҳар тағйири он ба аудити сатҳи
платформа меафтад. Гузоштани ин мантиқ ба ``apps/subscriptions`` маънои он
дошт, ки апп-и tenant-ӣ як роҳи навиштани БЕ дарвозаи платформа мегирад — ва
рӯзе касе онро аз view-и муштарӣ даъват мекард.

*** ЧАРО HARD DELETE УМУМАН ВУҶУД НАДОРАД ***

``Plan.delete()`` худаш ``ValidationError`` мепартояд (ниг. docstring-и
``apps/subscriptions/models.py``), вале ин сервис ҳатто чунин функсия
ПЕШНИҲОД намекунад: ягона роҳи хориҷ кардани план ``archive_plan`` аст.
``Subscription.plan`` ``SET_NULL`` аст, яъне ҳазфи физикӣ обунаи муштарии
пулакиро ба «бе план» табдил медод ва ҳамаи entitlement-ҳои ӯ хомӯшона гум
мешуданд — ҳодисаи молиявӣ, ки ҳеҷ log онро шарҳ намедод.

*** ҚАРОРИ ОШКОР: ПЛАНИ ДОРОИ ОБУНАИ ФАЪОЛ АРХИВ ШУДА МЕТАВОНАД ***

Ин ҷо ҲЕҶ санҷиши «оё касе ин планро истифода мебарад?» НЕСТ ва ин қасдан
аст. Архив ду чизи ҶУДОро мекунад:

* план аз каталоги ОММАВӢ мебарояд (``GET /api/v1/plans/`` ду филтри
  мустақил дорад: ``is_public=True`` ва ``archived_at IS NULL``) — яъне
  муштарии НАВ дигар онро интихоб карда наметавонад;
* обунаҳои МАВҶУДА бетағйир кор мекунанд — ``Subscription.plan`` ҳамон сатрро
  нигоҳ медорад ва ``merged_entitlements()`` ҳамон қиматҳоро медиҳад.

Роҳи дигар («агар обуна ҳаст — архив манъ») дар амал маънои «плани кӯҳнаро
ҳеҷ гоҳ хомӯш карда наметавонӣ»-ро дошт: маҳз плане, ки муштариён доранд,
плани лозими хориҷкунист (нархномаи нав меояд, кӯҳна барои муштариёни кӯҳна
мемонад). Барои он ки ин қарор дар ҷавоб НАМОЁН бошад, ``archive_plan``
шумораи обунаҳои зиндаро ҳисоб мекунад ва онро ҳам ба аудит, ҳам ба ҷавоби
API (``active_subscriptions``) мегузорад.

*** ВАЛИДАТСИЯ АЗ РЕЕСТРИ КОД, НА АЗ БАЗА ***

``entitlements``/``limits`` ``JSONField``-и озоданд ва база ҳеҷ чизро
намесанҷад. Калиди хатои имло (``"crm_pro": true``) хомӯшона қабул мешуд ва
``has_feature("crm_pro")`` абадӣ ``False`` медод — «имконияти фурӯхташуда»-и
ҳеҷ гоҳ кор накарда. Аз ин рӯ ҳар навиштан аз ``feature_registry`` ва
``limit_registry`` мегузарад ва калиди ношинос 422-и ``plan_feature_unknown``
мегирад бо рӯйхати ПУРРАИ калидҳои эътирофшуда дар ``details``.
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation
from typing import Any

from django.db import transaction
from django.db.models import Count, Q, QuerySet

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils.money import SUPPORTED_CURRENCIES, to_money
from apps.subscriptions.feature_registry import FEATURE_CODES, is_valid_feature
from apps.subscriptions.limit_registry import LIMIT_CODES, is_valid_limit
from apps.subscriptions.models import BillingPeriod, Plan, Subscription

from .services_platform import AUDIT_SOURCE_PLATFORM

#: Чанд коди план дар тамғаи аудити `plans_reordered` ошкор нишон дода шавад.
#: Каталоги воқеӣ метавонад даҳҳо план дошта бошад ва ҳадди сутун 255 аст.
_AUDIT_LABEL_CODES = 5

__all__ = [
    "PLAN_WRITABLE_FIELDS",
    "archive_plan",
    "create_plan",
    "plan_queryset",
    "plan_row",
    "reorder_plans",
    "update_plan",
    "validate_entitlements",
    "validate_limits",
]

#: Майдонҳое, ки аз API навишта мешаванд. Рӯйхати ОШКОР — вагарна ҳар майдони
#: нави модел (масалан майдони дохилии ҳисоботӣ) худ ба худ ба сарҳади
#: навиштан мебаромад.
PLAN_WRITABLE_FIELDS: tuple[str, ...] = (
    "code",
    "name",
    "description",
    "billing_period",
    "monthly_price",
    "annual_price",
    "currency",
    "trial_days",
    "is_public",
    "is_active",
    "sort_order",
    "entitlements",
    "limits",
)

#: Ҳолатҳои обунае, ки «план ҳоло ҳам истифода мешавад»-ро нишон медиҳанд.
#: Ҳамон рӯйхати ``Subscription.LIVE_STATUSES`` + ``past_due``: муштарии
#: қарздор ҳанӯз муштарист ва планро нигоҳ медорад.
PLAN_IN_USE_STATUSES: tuple[str, ...] = (
    Subscription.Status.TRIAL,
    Subscription.Status.ACTIVE,
    Subscription.Status.GRACE_PERIOD,
    Subscription.Status.PAST_DUE,
)


# =============================================================================
# 1. Валидатсия аз реестрҳои КОД
# =============================================================================
def _unknown(field: str, unknown: list[str], known: tuple[str, ...]) -> err.PlanFeatureUnknown:
    """``details``-и ЯГОНА барои ҳарду реестр — қарордоди панели платформа."""
    return err.PlanFeatureUnknown(
        details={"field": field, "unknown": sorted(unknown), "known": list(known)},
    )


def validate_entitlements(raw: Any) -> dict[str, bool]:
    """``{feature: bool}`` бо калидҳои ``feature_registry``.

    Қимат ҳамеша ба ``bool`` оварда мешавад: JSON метавонад ``1``/``"yes"``
    диҳад ва ҳар тафсири минбаъда (``if value``) дар ду ҷои гуногун ду натиҷа
    медод. Як шакли муқаррар — як маъно.
    """
    if raw is None:
        return {}
    if not isinstance(raw, dict):
        raise err.ValidationError(
            "`entitlements` бояд объект бошад.",
            details=[{"field": "entitlements", "code": "invalid"}],
        )
    unknown = [key for key in raw if not is_valid_feature(str(key))]
    if unknown:
        raise _unknown("entitlements", unknown, FEATURE_CODES)
    return {str(key): bool(value) for key, value in raw.items()}


def validate_limits(raw: Any) -> dict[str, int | None]:
    """``{limit: int | None}`` бо калидҳои ``limit_registry``.

    ``None`` ҚАСДАН нигоҳ дошта мешавад ва ба ``0`` табдил НАМЕЁБАД: дар
    ``services_entitlements.get_limit`` ``None`` маънои БЕМАҲДУДИЯТ ва ``0``
    маънои «тамоман манъ»-ро дорад. Омехтани онҳо плани ``enterprise``-ро ба
    плани комилан баста табдил медод.
    """
    if raw is None:
        return {}
    if not isinstance(raw, dict):
        raise err.ValidationError(
            "`limits` бояд объект бошад.",
            details=[{"field": "limits", "code": "invalid"}],
        )
    unknown = [key for key in raw if not is_valid_limit(str(key))]
    if unknown:
        raise _unknown("limits", unknown, LIMIT_CODES)

    cleaned: dict[str, int | None] = {}
    for key, value in raw.items():
        if value is None:
            cleaned[str(key)] = None
            continue
        try:
            number = int(value)
        except (TypeError, ValueError):
            raise err.ValidationError(
                "Ҳадди план бояд адади бутун ё `null` бошад.",
                details=[{"field": f"limits.{key}", "code": "invalid"}],
            ) from None
        if number < 0:
            raise err.ValidationError(
                "Ҳадди план манфӣ шуда наметавонад.",
                details=[{"field": f"limits.{key}", "code": "min_value"}],
            )
        cleaned[str(key)] = number
    return cleaned


def _validate_scalars(data: dict[str, Any]) -> None:
    """Санҷишҳои содда, ки ба ҳеҷ реестр вобаста нестанд."""
    period = data.get("billing_period")
    if period is not None and period not in BillingPeriod.values:
        raise err.ValidationError(
            "Давраи ҳисоб нодуруст аст.",
            details=[{"field": "billing_period", "code": "invalid_choice"}],
        )
    currency = data.get("currency")
    if currency is not None and currency not in SUPPORTED_CURRENCIES:
        raise err.ValidationError(
            "Валюта дастгирӣ намешавад.",
            details=[{"field": "currency", "code": "invalid_choice"}],
        )
    for field in ("monthly_price", "annual_price"):
        value = data.get(field)
        if value is None:
            continue
        try:
            amount = to_money(value)
        except (InvalidOperation, ValueError, TypeError):
            raise err.ValidationError(
                "Нарх бояд адад бошад.",
                details=[{"field": field, "code": "invalid"}],
            ) from None
        if amount < Decimal("0.00"):
            raise err.ValidationError(
                "Нарх манфӣ шуда наметавонад.",
                details=[{"field": field, "code": "min_value"}],
            )
        data[field] = amount


def _normalise(data: dict[str, Any]) -> dict[str, Any]:
    """Танҳо майдонҳои иҷозатшуда, бо валидатсияи пурра."""
    cleaned = {key: value for key, value in data.items() if key in PLAN_WRITABLE_FIELDS}
    _validate_scalars(cleaned)
    if "entitlements" in cleaned:
        cleaned["entitlements"] = validate_entitlements(cleaned["entitlements"])
    if "limits" in cleaned:
        cleaned["limits"] = validate_limits(cleaned["limits"])
    return cleaned


# =============================================================================
# 2. Хониш
# =============================================================================
def plan_queryset(params: dict[str, Any] | None = None) -> QuerySet:
    """Ҳамаи планҳо (архившуда ҲАМ) бо филтрҳои панел.

    Фарқи ҳалкунанда аз ``PlanCatalogView``-и оммавӣ: он ҷо ду филтри собит
    (``is_public``/``archived_at``) ҳаст ва плани дохилӣ ҳеҷ гоҳ дида
    намешавад. Ин ҷо баръакс — оператор бояд ҲАМАРО бинад, вагарна плани
    архившударо барқарор карда наметавонист.
    """
    params = params or {}
    queryset: QuerySet = Plan.objects.all().order_by("sort_order", "code")

    archived = _as_bool(params.get("archived"))
    if archived is True:
        queryset = queryset.filter(archived_at__isnull=False)
    elif archived is False:
        queryset = queryset.filter(archived_at__isnull=True)

    public = _as_bool(params.get("is_public"))
    if public is not None:
        queryset = queryset.filter(is_public=public)

    active = _as_bool(params.get("is_active"))
    if active is not None:
        queryset = queryset.filter(is_active=active)

    period = (params.get("billing_period") or "").strip()
    if period:
        queryset = queryset.filter(billing_period=period)

    search = (params.get("q") or params.get("search") or "").strip()
    if search:
        queryset = queryset.filter(Q(code__icontains=search) | Q(name__icontains=search))
    return queryset


def _as_bool(raw: Any) -> bool | None:
    if raw is None or raw == "":
        return None
    if isinstance(raw, bool):
        return raw
    return str(raw).strip().lower() in ("1", "true", "yes", "on")


def subscription_counts(plan_ids: list) -> dict:
    """``{plan_id: шумораи обунаи ЗИНДА}`` — як дархост, бе N+1."""
    if not plan_ids:
        return {}
    rows = (
        Subscription.all_objects.alive()
        .filter(plan_id__in=plan_ids, status__in=PLAN_IN_USE_STATUSES)
        .values("plan_id")
        .annotate(total=Count("id"))
    )
    return {row["plan_id"]: row["total"] for row in rows}


def plan_row(plan: Plan, *, active_subscriptions: int = 0) -> dict:
    """Сатри план барои панел — бо шумораи обунаҳои зинда.

    Ин рақам маҳз он чизест, ки оператор пеш аз архив кардан бояд бубинад:
    сервис архивро МАНЪ намекунад (ниг. docstring-и модул), вале «ин план 340
    муштарии фаъол дорад» қарорро огоҳона мекунад.
    """
    return {
        "id": plan.pk,
        "code": plan.code,
        "name": plan.name,
        "description": plan.description,
        "billing_period": plan.billing_period,
        "monthly_price": plan.monthly_price,
        "annual_price": plan.annual_price,
        "currency": plan.currency,
        "trial_days": plan.trial_days,
        "is_public": plan.is_public,
        "is_active": plan.is_active,
        "sort_order": plan.sort_order,
        "entitlements": plan.entitlements or {},
        "limits": plan.limits or {},
        "archived_at": plan.archived_at,
        "is_archived": plan.is_archived,
        "active_subscriptions": int(active_subscriptions),
        "created_at": plan.created_at,
        "updated_at": plan.updated_at,
    }


def plan_rows(plans) -> list[dict]:
    plans = list(plans)
    counts = subscription_counts([plan.pk for plan in plans])
    return [plan_row(plan, active_subscriptions=counts.get(plan.pk, 0)) for plan in plans]


def get_plan_or_404(plan_id) -> Plan:
    """План аз ``pk``; архившуда низ ёфт мешавад (панел ҳамаро мебинад)."""
    try:
        plan = Plan.objects.filter(pk=plan_id).first()
    except (ValueError, TypeError):  # pragma: no cover — роҳи муҳофизатӣ
        plan = None
    if plan is None:
        raise err.PlanNotFound(details={"plan_id": str(plan_id)})
    return plan


# =============================================================================
# 3. Навиштан — ҳар тағйир бо аудит
# =============================================================================
def _audit(action: str, plan: Plan, *, actor, request, **metadata) -> None:
    audit.record(
        action,
        actor=actor,
        entity_type="plan",
        entity_id=plan.pk,
        entity_label=plan.code,
        severity="critical",
        source=AUDIT_SOURCE_PLATFORM,
        request=request,
        metadata={"plan_code": plan.code, **metadata},
    )


@transaction.atomic
def create_plan(*, actor, request=None, **data) -> Plan:
    """Плани нав. Коди такрорӣ 400-и ``validation_error`` мегирад.

    Санҷиши ошкори код пеш аз ``create`` меистад, гарчанде ``Plan.code``
    ``unique=True`` аст: ``IntegrityError`` ба 500 мерасид ва мизоҷ ҳеҷ гоҳ
    намедонист, ки маҳз КОД такрорист. Constraint ҳимояи ОХИРИН мемонад.
    """
    cleaned = _normalise(data)
    code = (cleaned.get("code") or "").strip()
    if not code:
        raise err.ValidationError(
            "Коди план ҳатмист.", details=[{"field": "code", "code": "required"}]
        )
    if Plan.objects.filter(code=code).exists():
        raise err.ValidationError(
            "План бо ин код аллакай вуҷуд дорад.",
            details=[{"field": "code", "code": "unique"}],
        )
    cleaned["code"] = code

    plan = Plan.objects.create(**cleaned)
    _audit(
        "platform.plan_created",
        plan,
        actor=actor,
        request=request,
        entitlements=plan.entitlements,
        limits=plan.limits,
    )
    return plan


@transaction.atomic
def update_plan(plan: Plan, *, actor, request=None, **data) -> Plan:
    """Тағйири қисмӣ (``PATCH``). ``code`` тағйир НАМЕЁБАД.

    *** ЧАРО ``code`` ТАҒЙИРНОПАЗИР АСТ ***

    ``Subscription.plan_code`` нусхаи МУНҶАМИДи код аст ва ``BillingInvoice.
    plan_code`` низ. Ивази коди план ин ду нусхаро аз сатри воқеӣ ҷудо мекард:
    ҳисобномаи кӯҳна ба коде ишора мекард, ки дигар вуҷуд надорад, ва
    ҳисоботи «тақсими планҳо» як планро ду бор мешумурд. Номи НАМОИШӢ
    (``name``) озодона иваз мешавад — маҳз он ба муштарӣ нишон дода мешавад.
    """
    cleaned = _normalise(data)
    incoming_code = (cleaned.pop("code", "") or "").strip()
    if incoming_code and incoming_code != plan.code:
        raise err.ValidationError(
            "Коди план пас аз сохтан тағйир намеёбад.",
            details=[{"field": "code", "code": "immutable"}],
        )
    if not cleaned:
        return plan

    before = {field: getattr(plan, field) for field in cleaned}
    for field, value in cleaned.items():
        setattr(plan, field, value)
    plan.save(update_fields=[*cleaned.keys(), "updated_at"])

    audit.record(
        "platform.plan_updated",
        actor=actor,
        entity_type="plan",
        entity_id=plan.pk,
        entity_label=plan.code,
        old_values=before,
        new_values=cleaned,
        severity="critical",
        source=AUDIT_SOURCE_PLATFORM,
        request=request,
        metadata={"plan_code": plan.code, "fields": sorted(cleaned)},
    )
    return plan


@transaction.atomic
def archive_plan(plan: Plan, *, actor, request=None, reason: str = "") -> tuple[Plan, int]:
    """Планро аз каталог мебарорад. Обунаҳои мавҷуда бетағйир мемонанд.

    Такрор БЕХАТАР аст: ``Plan.archive()`` плани аллакай архившударо бе
    тағйир мемонад ва ин ҷо сатри аудити дуюм сохта намешавад. Ҳамон қарори
    ``revoke_membership``: амали идемпотентӣ набояд журналро бо ҳодисаҳои
    такрорӣ пур кунад.
    """
    in_use = int(subscription_counts([plan.pk]).get(plan.pk, 0))
    if plan.is_archived:
        return plan, in_use

    plan.archive()
    _audit(
        "platform.plan_archived",
        plan,
        actor=actor,
        request=request,
        reason=reason or "",
        active_subscriptions=in_use,
    )
    return plan, in_use


@transaction.atomic
def reorder_plans(items: list[dict], *, actor, request=None) -> list[Plan]:
    """``[{id, sort_order}, …]`` → тартиби нави каталог.

    Ҳамаи сатрҳо дар ЯК транзаксия навишта мешаванд: тартиби нимнавшуда дар
    каталоги оммавӣ ҷои ду планро ҷой иваз мекард ва саҳифаи нархнома
    «ҷаҳиш» мехӯрд. ID-и ношинос тамоми амалро рад мекунад (404) — ҷавоби
    қисман иҷрошуда аз хатои ошкор бадтар аст.
    """
    if not items:
        raise err.ValidationError(
            "Рӯйхати `items` холӣ аст.",
            details=[{"field": "items", "code": "required"}],
        )

    plans_by_id = {
        str(plan.pk): plan for plan in Plan.objects.filter(pk__in=[i["id"] for i in items])
    }
    missing = [str(item["id"]) for item in items if str(item["id"]) not in plans_by_id]
    if missing:
        raise err.PlanNotFound(details={"plan_ids": missing})

    updated: list[Plan] = []
    for item in items:
        plan = plans_by_id[str(item["id"])]
        order = int(item["sort_order"])
        if plan.sort_order == order:
            continue
        plan.sort_order = order
        plan.save(update_fields=["sort_order", "updated_at"])
        updated.append(plan)

    if updated:
        # Тамға бояд ХОНДАНӢ монад: `audit.record` сатри аз ҳад дарозро мебурад,
        # вале буридани кӯр коди охиринро дар мобайн нимкора мемонд. Барои
        # ҳамин ин ҷо аз рӯи КОДҲОИ пурра бурида мешавад. Рӯйхати пурра дар
        # `new_values` (JSON, бе ҳад) мемонад — ҳеҷ маълумот гум намешавад.
        shown = [plan.code for plan in updated[:_AUDIT_LABEL_CODES]]
        rest = len(updated) - len(shown)
        audit.record(
            "platform.plans_reordered",
            actor=actor,
            entity_type="plan",
            entity_label=",".join(shown) + (f" …ва боз {rest}" if rest else ""),
            new_values={plan.code: plan.sort_order for plan in updated},
            severity="warning",
            source=AUDIT_SOURCE_PLATFORM,
            request=request,
            metadata={"count": len(updated)},
        )
    return list(Plan.objects.filter(pk__in=[i["id"] for i in items]).order_by("sort_order", "code"))
