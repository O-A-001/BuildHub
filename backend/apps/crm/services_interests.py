"""Қабати хидматии ``UnitInterest`` — таваҷҷуҳи муштарӣ ба объекти мушаххас.

Ин модул ЯГОНА манбаи ҳақиқат барои ``UnitInterest`` аст. Ҳеҷ view, serializer
ё job набояд ``interest_level``, ``is_primary``, ``is_active`` ё snapshot-ҳоро
мустақиман нависад: ҳар тағйир бояд аз ин ҷо гузарад, вагарна таърих, аудит ва
optimistic locking гум мешаванд.

Тартиби ҳатмии ҳар mutation (ҳамон қоидаи Phase 2 ва ``services_leads``):

1. ``expected_version`` аз payload гирифта мешавад;
2. ``transaction.atomic()`` кушода мешавад;
3. сатр бо ``lock_and_check`` қулф ва version-и он бо ҳолати ВОҚЕИИ база
   муқоиса мешавад — маҳз дар ин ҷо, на пеш аз қулф;
4. қоидаҳои домен санҷида мешаванд;
5. тағйирот навишта мешавад ва ``row_version`` як воҳид зиёд мешавад;
6. сатри append-only-и ``UnitInterestHistory`` илова мешавад;
7. ``audit.record(...)``;
8. огоҳинома + рӯйдоди realtime.

**Чаро snapshot-ҳо ТАҒЙИРНОПАЗИРАНД.** ``price_snapshot``/``unit_snapshot``
маҳз он чиро сабт мекунанд, ки дар лаҳзаи пешниҳод ба муштарӣ гуфта шуд. Агар
онҳо дар ``update`` аз нав навишта мешуданд, баъди ҳар тағйири нархи объект
таърихи пешниҳод хомӯшона «дуруст» мешуд ва ҳангоми ихтилоф исбот кардани
шарти ваъдашуда ғайриимкон мегашт. Барои ҳамин онҳо танҳо ЯК БОР — дар
``create_interest`` — навишта мешаванд ва дар serializer read-only ҳастанд.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from decimal import Decimal, InvalidOperation
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.properties.models import Unit

from . import events
from .models import CRMHistorySource, UnitInterest, UnitInterestHistory

log = logging.getLogger("buildhub.crm")

#: Slug-и entity барои audit ва ``lock_and_check``.
UNIT_INTEREST_ENTITY = "crm_unit_interest"

#: Иҷозате, ки ҳам барои ҳар навиштан ва ҳам барои ``force`` лозим аст.
MANAGE_PERMISSION = "crm_unit_interest.manage"
VIEW_PERMISSION = "crm_unit_interest.view"

#: Майдонҳое, ки ``update_interest`` тағйир дода метавонад — рӯйхати САФЕД.
#:
#: ``is_primary``, ``is_active``, snapshot-ҳо ва ҳамаи FK-ҳо дар ин ҷо НЕСТАНД:
#: ҳар кадоми онҳо мантиқи худро дорад (make-primary атомист, reject/restore
#: сабаб ва санҷиши дубликат доранд, snapshot тағйирнопазир аст). Рӯйхати сиёҳ
#: намегирем, зеро майдони НАВИ модел он гоҳ худ аз худ таҳриршаванда мешуд.
UPDATABLE_FIELDS: tuple[str, ...] = ("interest_level", "note", "quoted_price", "source")


# --- Сиёсати ҳолати объект ---------------------------------------------------
#: Ҳолатҳое, ки таваҷҷуҳи навро ҲЕҶ ГОҲ иҷозат намедиҳанд.
#:
#: ``archived`` объекти аз ҳисоб бароварда аст: он дигар ба каталог намегардад,
#: бинобар ин «таваҷҷуҳ»-и нав ба он маънои воқеӣ надорад ва ҳисоботи талаботро
#: вайрон мекунад. Ин рад бе ``force`` низ бетағйир аст.
BLOCKED_UNIT_STATUSES: tuple[str, ...] = (Unit.Status.ARCHIVED,)

#: Ҳолатҳое, ки танҳо бо ``force=True`` + ``crm_unit_interest.manage`` мегузаранд.
#:
#: ``sold``/``cancelled`` — объект аз бозор баромадааст. Вале сабти таваҷҷуҳ ба
#: он ҳанӯз ҳам маънои воқеӣ дорад: аналитикаи талабот («мардум маҳз ҳамин
#: планировкаро мехостанд») ва омодагӣ ба бекоршавии эҳтимолии фурӯш. Барои
#: ҳамин он на манъ, балки бо ҷавобгарии ошкоро иҷозат дода мешавад.
FORCE_REQUIRED_UNIT_STATUSES: tuple[str, ...] = (Unit.Status.SOLD, Unit.Status.CANCELLED)

#: Ҳолатҳое, ки иҷозат доранд, вале дар ҷавоб ОГОҲӢ бармегардонанд.
#:
#: Объект машғул ё муваққатан баста аст: агент бояд бидонад, ки ин интихоб
#: кафолати дастрасӣ надорад — вале худи сабт манъ нест, зеро банд метавонад
#: мӯҳлаташ гузарад ё бекор шавад.
WARNING_UNIT_STATUSES: tuple[str, ...] = (
    Unit.Status.RESERVED,
    Unit.Status.BOOKED,
    Unit.Status.BLOCKED,
)

#: Рӯйхати САФЕДи ҳолатҳое, ки сабти таваҷҷуҳро иҷозат медиҳанд.
#:
#: Маҳз рӯйхати сафед, на сиёҳ: ҳолати НАВИ ``Unit`` то он даме манъ мемонад,
#: ки касе онро бошуурона ин ҷо илова кунад. Рӯйхати сиёҳ баръакс — ҳолати нав
#: хомӯшона иҷозат мегирифт ва хато танҳо баъди пешниҳод ба муштарӣ маълум мешуд.
ALLOWED_UNIT_STATUSES: tuple[str, ...] = (
    Unit.Status.DRAFT,
    Unit.Status.AVAILABLE,
    Unit.Status.RESERVED,
    Unit.Status.BOOKED,
    Unit.Status.BLOCKED,
    Unit.Status.NOT_FOR_SALE,
)


# --- Ёридиҳандаҳои дохилӣ ----------------------------------------------------
def _money(value: Any) -> str | None:
    """Пулро ба САТР табдил медиҳад — ҳеҷ гоҳ ``float``.

    ``JSONField`` ``Decimal``-ро сериализатсия карда наметавонад, ва табдил ба
    ``float`` дақиқии тангаҳоро вайрон мекунад. Бинобар ин snapshot сатр нигоҳ
    медорад ва ҳангоми хондан бе талафот ба ``Decimal`` бармегардад.
    """
    if value is None:
        return None
    return str(Decimal(value))


def _require_reason(reason: str, *, field: str = "reason", **details: Any) -> str:
    """Сабаби холиро рад мекунад ва матни тозашударо бармегардонад."""
    cleaned = (reason or "").strip()
    if not cleaned:
        raise err.ValidationError(
            "Барои ин амал сабаб ҳатмист.", details={"field": field, **details}
        )
    return cleaned[:255]


def _same_company(company, *objects: Any) -> None:
    """Ҳамаи истинодҳо бояд ба ҲАМОН tenant тааллуқ дошта бошанд.

    Санҷиш маҳз дар қабати service аст, на дар serializer: serializer-и
    навишт queryset-и худро маҳдуд НАМЕкунад, то ID-и ширкати дигар ба хатои
    норавшани «вуҷуд надорад» табдил наёбад — қарордод ``cross_tenant_reference``
    -и ошкорро талаб мекунад (ҳамон қоидаи ``AssignLeadSerializer``).
    """
    for obj in objects:
        if obj is None:
            continue
        if getattr(obj, "company_id", None) != company.id:
            raise err.CrossTenantReference(
                details={
                    "entity": obj.__class__.__name__.lower(),
                    "entity_id": str(getattr(obj, "pk", "")),
                }
            )


def _guard_links(*, contact, lead, opportunity) -> None:
    """Мувофиқати lead / opportunity / contact-ро месанҷад.

    Ду инвариант ҳимоя мешаванд:

    1. агар ҳам ``lead`` ва ҳам ``opportunity`` дода шаванд, deal бояд маҳз аз
       ҳамон lead сохта шуда бошад — вагарна як сатри таваҷҷуҳ ду занҷири
       гуногуни фурӯшро ба ҳам мечаспонд ва ҳисобот бемаъно мешуд;
    2. ``contact`` бояд ҳамон муштарии lead/deal бошад — вагарна «таваҷҷуҳи
       муштарии A» дар deal-и муштарии B пайдо мешуд.
    """
    if lead is not None and opportunity is not None and opportunity.lead_id != lead.pk:
        raise err.ValidationError(
            "Deal ба ин lead тааллуқ надорад.",
            details={
                "field": "opportunity",
                "reason": "opportunity_lead_mismatch",
                "lead_id": str(lead.pk),
                "opportunity_lead_id": (str(opportunity.lead_id) if opportunity.lead_id else None),
            },
        )
    for name, holder in (("lead", lead), ("opportunity", opportunity)):
        if holder is None:
            continue
        if holder.contact_id != contact.pk:
            raise err.ValidationError(
                "Контакт ба ин lead/deal мувофиқ нест.",
                details={
                    "field": "contact",
                    "reason": f"{name}_contact_mismatch",
                    "contact_id": str(contact.pk),
                    "expected_contact_id": str(holder.contact_id),
                },
            )


def _lock_unit(*, unit_id, company) -> Unit:
    """Сатри объектро қулф мекунад (бе санҷиши version).

    Қулф лозим аст, то байни хондани ҳолат ва навиштани таваҷҷуҳ касе объектро
    ба ``sold``/``archived`` набарад: вагарна санҷиши сиёсати ҳолат ба маълумоти
    кӯҳна асос меёфт ва snapshot нархи дигарро сабт мекард.
    """
    unit = Unit.objects.for_company(company).select_for_update().filter(pk=unit_id).first()
    if unit is None:
        raise err.NotFound()
    return unit


def _map_integrity_error(exc: IntegrityError) -> err.AppError:
    """``IntegrityError``-и база ба хатои домении фаҳмо табдил меёбад.

    Ҳимояи охирин ҳамеша дар САТҲИ база аст: ду transaction-и ҳамзамон
    метавонанд ҳарду «дубликат нест»-ро бинанд ва танҳо unique index сатри
    дуюмро рад мекунад. Матни хато дар PostgreSQL номи constraint-ро дар бар
    мегирад, дар SQLite бошад номи сутунҳоро — ҳарду шакл санҷида мешавад, то
    корбар дар ҳеҷ муҳит 500 нагирад.
    """
    text = str(exc)
    if "uq_unit_interest_opp_unit" in text or (".opportunity_id" in text and ".unit_id" in text):
        return err.DuplicateUnitInterest(
            details={"reason": "concurrent_create", "constraint": "uq_unit_interest_opp_unit"}
        )
    if "uq_unit_interest_primary" in text or ".opportunity_id" in text:
        return err.Conflict(
            "Дар ин deal аллакай объекти асосӣ мавҷуд аст.",
            details={"reason": "primary_exists", "constraint": "uq_unit_interest_primary"},
        )
    return err.Conflict(details={"reason": "integrity_error"})


# --- Snapshot-ҳо -------------------------------------------------------------
def price_snapshot(unit: Unit) -> dict[str, Any]:
    """Нусхаи нархи объект дар лаҳзаи сабти таваҷҷуҳ.

    Ҳамаи қиматҳои пулӣ САТРи ``Decimal``-анд (ниг. ``_money``). Ин dict баъди
    сохтан ҲЕҶ ГОҲ аз нав навишта намешавад.
    """
    final = unit.final_price if unit.final_price is not None else unit.current_price
    return {
        "currency": unit.currency,
        "base_price": _money(unit.base_price),
        "discount_type": unit.discount_type or "",
        "discount_value": _money(unit.discount_value),
        "discount_amount": _money(unit.discount_amount),
        "final_price": _money(final),
        "price_per_m2": _money(unit.price_per_m2),
        "pricing_area_type": unit.pricing_area_type or "",
        "captured_at": timezone.now().isoformat(),
    }


def unit_snapshot(unit: Unit) -> dict[str, Any]:
    """Нусхаи хусусиятҳои объект дар лаҳзаи сабти таваҷҷуҳ.

    Барои он лозим аст, ки баъдтар — ҳатто агар объект аз нав рақамгузорӣ шавад,
    ҳолаташ иваз шавад ё аз бино кӯчонида шавад — маълум монад, ки маҳз чӣ ба
    муштарӣ нишон дода шуда буд.
    """
    return {
        "number": unit.number,
        "internal_code": unit.internal_code or "",
        "project_id": str(unit.project_id) if unit.project_id else None,
        "building_id": str(unit.building_id) if unit.building_id else None,
        "floor_number": unit.floor_number,
        "rooms": unit.rooms,
        "bedrooms": unit.bedrooms,
        "total_area": _money(unit.total_area),
        "finishing_type": unit.finishing_type or "",
        "view_type": unit.view_type or "",
        "status": unit.status,
        "captured_at": timezone.now().isoformat(),
    }


# --- Сиёсати ҳолати объект ---------------------------------------------------
def evaluate_unit_status(
    unit: Unit,
    *,
    force: bool = False,
    has_permission: Callable[[str], bool] | None = None,
) -> list[dict[str, Any]]:
    """Сиёсати ҳолати объектро татбиқ мекунад ва рӯйхати ОГОҲӢ бармегардонад.

    Сиёсати пурра (ҳуҷҷати расмии ин қоида маҳз ҳамин docstring аст):

    * ``archived`` -> РАД: ``unit_not_available``; ``force`` кӯмак намекунад;
    * ``sold``, ``cancelled`` -> бе ``force=True`` РАД (``unit_not_available``);
      бо ``force=True`` ва иҷозати ``crm_unit_interest.manage`` иҷозат дода
      мешавад, вале дар ҷавоб ``warnings: [...]`` бармегардад;
    * ``reserved``, ``booked``, ``blocked`` -> иҷозат бо ОГОҲӢ;
    * ``available``, ``not_for_sale``, ``draft`` -> иҷозат бе огоҳӣ;
    * ҳолати дар рӯйхати сафед НАБУДА -> РАД (ҳимоя барои ҳолатҳои оянда).
    """
    status = unit.status
    base_details: dict[str, Any] = {"unit_id": str(unit.pk), "status": status}

    if status in BLOCKED_UNIT_STATUSES:
        raise err.UnitNotAvailable(
            "Объекти бойгонишуда таваҷҷуҳи нав қабул намекунад.",
            details={**base_details, "reason": "unit_archived", "forceable": False},
        )

    if status in FORCE_REQUIRED_UNIT_STATUSES:
        if not force:
            raise err.UnitNotAvailable(
                "Объект аз бозор баромадааст; барои сабт ``force`` лозим аст.",
                details={
                    **base_details,
                    "reason": "unit_closed",
                    "forceable": True,
                    "force_permission": MANAGE_PERMISSION,
                },
            )
        if has_permission is None or not has_permission(MANAGE_PERMISSION):
            raise err.PermissionDenied(
                "Барои сабти таваҷҷуҳ ба объекти фурӯхта/бекоршуда иҷозати алоҳида лозим аст.",
                details={**base_details, "required_permission": MANAGE_PERMISSION},
            )
        return [
            {
                "code": "unit_closed",
                "status": status,
                "message": "Объект аз бозор баромадааст — сабт бо ҷавобгарии иҷрокунанда шуд.",
            }
        ]

    if status not in ALLOWED_UNIT_STATUSES:  # pragma: no cover - ҳимояи ҳолати оянда
        raise err.UnitNotAvailable(
            details={**base_details, "reason": "status_not_allowed", "forceable": False}
        )

    if status in WARNING_UNIT_STATUSES:
        return [
            {
                "code": "unit_busy",
                "status": status,
                "message": "Объект ҳоло машғул ё баста аст — дастрасии он кафолат нест.",
            }
        ]
    return []


# --- Таърих, аудит, огоҳинома ------------------------------------------------
def record_history(
    interest: UnitInterest,
    *,
    from_level: str,
    to_level: str,
    from_is_primary: bool | None,
    to_is_primary: bool | None,
    reason: str,
    source: str,
    metadata: dict | None,
    actor_role: str,
    version_before: int | None,
    actor,
) -> UnitInterestHistory:
    """Сатри append-only-и таърих.

    ``from_status``/``to_status``-и меросӣ ҳамон қиматҳои ``from_level``/
    ``to_level``-ро мегиранд, то ҳисоботи муштараки таърихи CRM бо як номи
    майдон кор кунад (ниг. docstring-и ``UnitInterestHistory``).
    """
    return UnitInterestHistory.objects.create(
        company=interest.company,
        unit_interest=interest,
        from_level=from_level or "",
        to_level=to_level or "",
        from_status=from_level or "",
        to_status=to_level or "",
        from_is_primary=from_is_primary,
        to_is_primary=to_is_primary,
        reason=reason or "",
        source=source,
        metadata=metadata or {},
        actor_role=actor_role or "",
        version_before=version_before,
        version_after=interest.row_version,
        changed_by=actor,
    )


def _audit_interest(
    action: str,
    interest: UnitInterest,
    *,
    actor,
    old: dict | None = None,
    new: dict | None = None,
    reason: str = "",
    severity: str = "notice",
) -> None:
    audit.record(
        f"{UNIT_INTEREST_ENTITY}.{action}",
        company=interest.company,
        actor=actor,
        entity_type=UNIT_INTEREST_ENTITY,
        entity_id=interest.pk,
        entity_label=str(interest)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        source="service",
    )


def _broadcast(interest: UnitInterest, event: str, **extra: Any) -> None:
    """Рӯйдоди realtime барои шоҳмоти инвентар (best-effort).

    Хатои қабати рӯйдод ҳеҷ гоҳ амали домениро вайрон намекунад — таваҷҷуҳ
    аллакай дар база сабт шудааст.

    Webhook-и берунӣ ҳатман пас аз commit — ниг. ``publish_inventory_event``.
    """
    from apps.integrations.hooks import publish_inventory_event

    payload = {
        "unit_interest_id": str(interest.pk),
        "unit_id": str(interest.unit_id),
        "opportunity_id": str(interest.opportunity_id) if interest.opportunity_id else None,
        "interest_level": interest.interest_level,
        "is_primary": interest.is_primary,
        "is_active": interest.is_active,
        **extra,
    }
    events.broadcast_crm(interest.company_id, event, payload)
    publish_inventory_event(interest.company_id, event, payload)


def _notify(interest: UnitInterest, *, actor, event: str, title: str, body: str = "") -> None:
    """Огоҳиномаи best-effort ба масъули deal (ё lead).

    Худи иҷрокунанда огоҳинома намегирад — ӯ натиҷаро дар ҷавоби HTTP мебинад.
    Нокомии қабати огоҳинома ҳеҷ гоҳ transaction-и домениро вайрон намекунад.
    """
    holder = interest.opportunity or interest.lead
    recipient = getattr(holder, "assigned_to", None) if holder is not None else None
    if recipient is None or (actor is not None and recipient.pk == actor.pk):
        return
    from apps.notifications import services as notifications

    try:
        notifications.notify(
            company=interest.company,
            recipient=recipient,
            type=event,
            title=title,
            body=body,
            data={
                "unit_interest_id": str(interest.pk),
                "unit_id": str(interest.unit_id),
                "interest_level": interest.interest_level,
            },
        )
    except Exception:  # pragma: no cover - огоҳинома best-effort аст
        log.debug("unit_interest_notify_failed", extra={"unit_interest_id": str(interest.pk)})


# --- Дубликат ва нарх --------------------------------------------------------
def active_duplicate(company, *, opportunity_id, unit_id, exclude_pk=None) -> UnitInterest | None:
    """Таваҷҷуҳи ФАЪОЛи ҳамон (deal, объект)-ро меёбад (ё ``None``).

    Ҳамеша дар дохили transaction ва баъди қулфи объект даъват шавад: берун аз
    қулф натиҷа фавран кӯҳна мешавад.
    """
    if opportunity_id is None:
        return None
    queryset = UnitInterest.objects.for_company(company).filter(
        opportunity_id=opportunity_id, unit_id=unit_id, is_active=True
    )
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    return queryset.order_by("-created_at").first()


def assert_no_active_duplicate(company, *, opportunity_id, unit_id, exclude_pk=None) -> None:
    """Дубликати фаъолро рад мекунад бо ID-и сатри мавҷуда дар ``details``.

    ID-и сатри мавҷуда ҳатмист: бе он UI танҳо «хато» нишон медиҳад, ҳол он ки
    қадами дурусти корбар кушодани ҳамон сатри мавҷуда аст.
    """
    existing = active_duplicate(
        company, opportunity_id=opportunity_id, unit_id=unit_id, exclude_pk=exclude_pk
    )
    if existing is None:
        return
    raise err.DuplicateUnitInterest(
        details={
            "reason": "active_interest_exists",
            "unit_interest_id": str(existing.pk),
            "opportunity_id": str(opportunity_id),
            "unit_id": str(unit_id),
            "interest_level": existing.interest_level,
        }
    )


def resolve_quoted_price(quoted_price: Any, unit: Unit) -> Decimal | None:
    """Нархи пешниҳодшударо ба ``Decimal`` меорад — ҳеҷ гоҳ ``float``.

    Агар клиент нарх нафиристад, нархи ҷории объект (``final_price``, вагарна
    ``current_price``) гирифта мешавад: пешниҳоди бе нарх маъно надорад ва
    гузоштани ``None`` баъдтар ба ҳисоботи холӣ табдил меёфт.
    """
    raw = quoted_price
    if raw is None:
        raw = unit.final_price if unit.final_price is not None else unit.current_price
    if raw is None:
        return None
    try:
        value = Decimal(raw)
    except (TypeError, ValueError, InvalidOperation) as exc:
        raise err.InvalidPrice(details={"field": "quoted_price", "received": str(raw)}) from exc
    if value < 0:
        raise err.InvalidPrice(
            "Нархи пешниҳодшуда манфӣ буда наметавонад.",
            details={"field": "quoted_price", "received": str(value)},
        )
    return value


# --- A) сохтан ---------------------------------------------------------------
def create_interest(
    *,
    company,
    contact,
    unit,
    actor=None,
    lead=None,
    opportunity=None,
    interest_level: str = UnitInterest.InterestLevel.INTERESTED,
    note: str = "",
    quoted_price: Any = None,
    source: str = CRMHistorySource.MANUAL,
    force: bool = False,
    has_permission: Callable[[str], bool] | None = None,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[UnitInterest, list[dict[str, Any]]]:
    """Таваҷҷуҳи навро месозад ва нарх/объектро дар ҳамон лаҳза «мунҷамид» мекунад.

    Тартиб: санҷиши tenant ва пайвандҳо -> қулфи объект -> сиёсати ҳолати объект
    -> санҷиши дубликати фаъол -> нарх -> ``INSERT`` (бо ҳимояи constraint) ->
    таърих -> audit -> огоҳинома/рӯйдод.

    **Сиёсати ҳолати объект** пурра дар ``evaluate_unit_status`` ҳуҷҷатнок аст:
    ``archived`` ҳамеша рад мешавад; ``sold``/``cancelled`` танҳо бо
    ``force=True`` ва иҷозати ``crm_unit_interest.manage``; ``reserved``/
    ``booked``/``blocked`` иҷозат доранд, вале ОГОҲӢ бармегардонанд.

    Бармегардонад: ``(interest, warnings)`` — ``warnings`` рӯйхати dict аст ва
    ҳатто ҳангоми муваффақият холӣ буда метавонад.
    """
    _same_company(company, contact, unit, lead, opportunity)
    _guard_links(contact=contact, lead=lead, opportunity=opportunity)

    with transaction.atomic():
        locked_unit = _lock_unit(unit_id=unit.pk, company=company)
        warnings = evaluate_unit_status(locked_unit, force=force, has_permission=has_permission)
        assert_no_active_duplicate(
            company,
            opportunity_id=opportunity.pk if opportunity is not None else None,
            unit_id=locked_unit.pk,
        )
        price = resolve_quoted_price(quoted_price, locked_unit)

        try:
            # Savepoint-и алоҳида: агар constraint сатрро рад кунад,
            # transaction-и берунӣ дар ҳолати «шикаста» намемонад ва мо хатои
            # домении тозаро мепартоем.
            with transaction.atomic():
                interest = UnitInterest.objects.create(
                    company=company,
                    lead=lead,
                    opportunity=opportunity,
                    contact=contact,
                    unit=locked_unit,
                    interest_level=interest_level,
                    source=source,
                    note=(note or "")[:512],
                    quoted_price=price,
                    quoted_currency=locked_unit.currency,
                    price_snapshot=price_snapshot(locked_unit),
                    unit_snapshot=unit_snapshot(locked_unit),
                    is_primary=False,
                    is_active=True,
                    created_by=actor,
                )
        except IntegrityError as exc:
            raise _map_integrity_error(exc) from exc

        record_history(
            interest,
            from_level="",
            to_level=interest.interest_level,
            from_is_primary=None,
            to_is_primary=interest.is_primary,
            reason="",
            source=source,
            metadata={**(metadata or {}), "created": True, "warnings": warnings},
            actor_role=actor_role,
            version_before=None,
            actor=actor,
        )
        _audit_interest(
            "created",
            interest,
            actor=actor,
            new={
                "unit_id": str(interest.unit_id),
                "interest_level": interest.interest_level,
                "quoted_price": _money(interest.quoted_price),
                "warnings": [item["code"] for item in warnings],
            },
        )

    _notify(
        interest,
        actor=actor,
        event="crm_unit_interest.created",
        title="Объекти нав ба рӯйхати таваҷҷуҳ илова шуд",
        body=locked_unit.number,
    )
    _broadcast(interest, events.UNIT_INTEREST_CREATED)
    return interest, warnings


# --- B) навсозӣ --------------------------------------------------------------
def update_interest(
    *,
    interest: UnitInterest,
    actor=None,
    expected_version: int,
    actor_role: str = "",
    history_source: str = CRMHistorySource.MANUAL,
    metadata: dict | None = None,
    **fields: Any,
) -> tuple[UnitInterest, UnitInterestHistory | None]:
    """Майдонҳои «мулоим»-и таваҷҷуҳро тағйир медиҳад.

    Танҳо ``interest_level``, ``note``, ``quoted_price`` ва ``source`` (ниг.
    ``UPDATABLE_FIELDS``). ``is_primary``, ``is_active``, snapshot-ҳо ва ҳамаи
    FK-ҳо аз ин ҷо ҲЕҶ ГОҲ тағйир намеёбанд: ҳар кадоми онҳо амали махсуси худро
    дорад ва snapshot умуман тағйирнопазир аст.

    ЭЗОҲ дар бораи номҳо: ``source`` дар ``**fields`` майдони МОДЕЛ аст (аз куҷо
    таваҷҷуҳ пайдо шуд), ҳол он ки ``history_source`` канали ҲАМИН амал аст
    (API, import, automation). Ду мафҳуми гуногунанд, бинобар ин ду ном доранд.

    Сатри таърих танҳо ҳангоми иваз шудани ``interest_level`` навишта мешавад —
    вагарна ҳар таҳрири матни ёддошт ҷадвали гузаришҳоро пур мекард ва он
    хондашаванда намемонд.
    """
    unknown = sorted(set(fields) - set(UPDATABLE_FIELDS))
    if unknown:
        raise err.ValidationError(
            "Ин майдонҳо аз навсозии оддӣ тағйир намеёбанд.",
            details={"fields": unknown, "allowed": list(UPDATABLE_FIELDS)},
        )

    with transaction.atomic():
        locked = lock_and_check(
            UnitInterest,
            pk=interest.pk,
            company=interest.company,
            expected_version=expected_version,
            entity_type=UNIT_INTEREST_ENTITY,
        )
        if not locked.is_active:
            # Сатри радшуда набояд «хомӯшона зинда» шавад: level-и нав дар сатри
            # ғайрифаъол ҳолати номувофиқ месохт ва санҷиши дубликати
            # ``restore``-ро убур мекард.
            raise err.ValidationError(
                "Таваҷҷуҳи радшударо таҳрир кардан мумкин нест.",
                details={"reason": "interest_inactive", "remedy": "restore"},
            )

        from_level = locked.interest_level
        version_before = locked.row_version
        touched: list[str] = []
        old_values: dict[str, Any] = {}

        if "interest_level" in fields:
            locked.interest_level = fields["interest_level"]
            touched.append("interest_level")
            old_values["interest_level"] = from_level
        if "note" in fields:
            old_values["note"] = locked.note
            locked.note = (fields["note"] or "")[:512]
            touched.append("note")
        if "quoted_price" in fields:
            old_values["quoted_price"] = _money(locked.quoted_price)
            locked.quoted_price = resolve_quoted_price(fields["quoted_price"], locked.unit)
            touched.append("quoted_price")
        if "source" in fields:
            old_values["source"] = locked.source
            locked.source = fields["source"]
            touched.append("source")

        if not touched:
            return locked, None

        locked.row_version += 1
        locked.save(update_fields=[*dict.fromkeys(touched), "row_version", "updated_at"])

        history = None
        if locked.interest_level != from_level:
            history = record_history(
                locked,
                from_level=from_level,
                to_level=locked.interest_level,
                from_is_primary=locked.is_primary,
                to_is_primary=locked.is_primary,
                reason="",
                source=history_source,
                metadata={**(metadata or {}), "action": "updated"},
                actor_role=actor_role,
                version_before=version_before,
                actor=actor,
            )
        _audit_interest(
            "updated",
            locked,
            actor=actor,
            old=old_values,
            new={field: _audit_value(getattr(locked, field)) for field in touched},
            severity="info",
        )
    return locked, history


def _audit_value(value: Any) -> Any:
    """Қимати майдонро барои журнал ба шакли JSON-бехатар меорад."""
    return _money(value) if isinstance(value, Decimal) else value


# --- C) объекти асосӣ --------------------------------------------------------
def _set_primary(
    row: UnitInterest,
    *,
    value: bool,
    reason: str,
    source: str,
    metadata: dict | None,
    actor_role: str,
    actor,
) -> UnitInterestHistory:
    """Парчами ``is_primary``-и сатри АЛЛАКАЙ ҚУЛФШУДАро мегузорад + таърих."""
    version_before = row.row_version
    from_is_primary = row.is_primary
    row.is_primary = value
    row.row_version += 1
    row.save(update_fields=["is_primary", "row_version", "updated_at"])
    return record_history(
        row,
        from_level=row.interest_level,
        to_level=row.interest_level,
        from_is_primary=from_is_primary,
        to_is_primary=value,
        reason=reason,
        source=source,
        metadata={**(metadata or {}), "action": "make_primary" if value else "unset_primary"},
        actor_role=actor_role,
        version_before=version_before,
        actor=actor,
    )


def make_primary(
    *,
    interest: UnitInterest,
    actor=None,
    expected_version: int,
    reason: str = "",
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[UnitInterest, list[UnitInterestHistory]]:
    """Ин таваҷҷуҳро объекти АСОСИИ deal мекунад — атомӣ ва бе ҳолати мобайнӣ.

    **Тартиб муҳим аст:** аввал сатри примариҳои КӮҲНА хомӯш карда мешавад ва
    танҳо баъд сатри нав фаъол мешавад. Агар баръакс мекардем,
    ``uq_unit_interest_primary`` маҳз дар мобайни transaction меафтод: index
    дар PostgreSQL пас аз ҲАР дастур санҷида мешавад (deferrable нест), пас
    дар лаҳзаи «ду примарӣ» дархост бо ``IntegrityError`` рад мешуд.

    Ҳарду сатр ``select_for_update`` мешаванд. Deadlock имконнопазир аст: ҳар
    transaction аввал сатри ҲАДАФи худро қулф мекунад ва баъд сатри примариро,
    ва примарӣ дар як deal ҲАМЕША аз як сатр зиёд нест — яъне ҳалқаи интизорӣ
    (A -> B ва ҳамзамон B -> A) сохта намешавад.

    Амал ИДЕМПОТЕНТ аст: агар сатр аллакай примарӣ бошад, ҳеҷ чиз тағйир
    намеёбад ва ``row_version`` зиёд намешавад — такрори дархост набояд
    ``stale_version``-и сохта диҳад.
    """
    with transaction.atomic():
        locked = lock_and_check(
            UnitInterest,
            pk=interest.pk,
            company=interest.company,
            expected_version=expected_version,
            entity_type=UNIT_INTEREST_ENTITY,
        )
        if locked.opportunity_id is None:
            raise err.ValidationError(
                "Объекти асосӣ танҳо дар доираи deal маъно дорад.",
                details={"field": "opportunity", "reason": "opportunity_required"},
            )
        if not locked.is_active:
            raise err.ValidationError(
                "Танҳо таваҷҷуҳи фаъол объекти асосӣ шуда метавонад.",
                details={"reason": "interest_inactive", "remedy": "restore"},
            )
        if locked.is_primary:
            return locked, []

        previous = (
            UnitInterest.objects.for_company(locked.company)
            .select_for_update()
            .filter(opportunity_id=locked.opportunity_id, is_primary=True, is_active=True)
            .exclude(pk=locked.pk)
            .first()
        )

        histories: list[UnitInterestHistory] = []
        if previous is not None:
            # ҚАДАМИ 1 — хомӯш кардани кӯҳна (вагарна constraint дар мобайн меафтад).
            histories.append(
                _set_primary(
                    previous,
                    value=False,
                    reason=reason,
                    source=source,
                    metadata={**(metadata or {}), "replaced_by": str(locked.pk)},
                    actor_role=actor_role,
                    actor=actor,
                )
            )
        # ҚАДАМИ 2 — фаъол кардани нав.
        try:
            with transaction.atomic():
                histories.append(
                    _set_primary(
                        locked,
                        value=True,
                        reason=reason,
                        source=source,
                        metadata={
                            **(metadata or {}),
                            "replaced": str(previous.pk) if previous else None,
                        },
                        actor_role=actor_role,
                        actor=actor,
                    )
                )
        except IntegrityError as exc:
            raise _map_integrity_error(exc) from exc

        _audit_interest(
            "made_primary",
            locked,
            actor=actor,
            old={"previous_primary_id": str(previous.pk) if previous else None},
            new={"is_primary": True, "unit_id": str(locked.unit_id)},
            reason=reason,
        )
    _notify(
        locked,
        actor=actor,
        event="crm_unit_interest.made_primary",
        title="Объекти асосии deal иваз шуд",
        body=locked.unit_snapshot.get("number", "") if locked.unit_snapshot else "",
    )
    _broadcast(locked, events.UNIT_INTEREST_MADE_PRIMARY)
    return locked, histories


# --- D) рад кардан -----------------------------------------------------------
def reject_interest(
    *,
    interest: UnitInterest,
    actor=None,
    expected_version: int,
    reason: str,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[UnitInterest, UnitInterestHistory]:
    """Таваҷҷуҳро рад мекунад (soft) — ``reason`` ҲАТМист.

    Сабаб маҷбурист, зеро маҳз рад кардани объектҳо ҳисоботи «чаро муштарӣ
    интихоб накард»-ро месозад: бе сабаб он ҳисобот танҳо рақами холӣ мемонад.

    ``DELETE`` умуман вуҷуд надорад: сатр ба таърихи фурӯш, ҳисобот ва талаботи
    марҳилаи deal вобаста аст. Агар примарӣ буд, парчами он низ хомӯш мешавад —
    вагарна deal объекти асосии «мурда» медошт.
    """
    cleaned_reason = _require_reason(reason, action="reject")

    with transaction.atomic():
        locked = lock_and_check(
            UnitInterest,
            pk=interest.pk,
            company=interest.company,
            expected_version=expected_version,
            entity_type=UNIT_INTEREST_ENTITY,
        )
        if not locked.is_active:
            raise err.ValidationError(
                "Таваҷҷуҳ аллакай рад шудааст.",
                details={"reason": "interest_inactive", "remedy": "restore"},
            )

        from_level = locked.interest_level
        from_is_primary = locked.is_primary
        version_before = locked.row_version

        locked.interest_level = UnitInterest.InterestLevel.REJECTED
        locked.is_active = False
        locked.is_primary = False
        locked.rejected_at = timezone.now()
        locked.rejection_reason = cleaned_reason
        locked.row_version += 1
        locked.save(
            update_fields=[
                "interest_level",
                "is_active",
                "is_primary",
                "rejected_at",
                "rejection_reason",
                "row_version",
                "updated_at",
            ]
        )
        history = record_history(
            locked,
            from_level=from_level,
            to_level=locked.interest_level,
            from_is_primary=from_is_primary,
            to_is_primary=False,
            reason=cleaned_reason,
            source=source,
            metadata={**(metadata or {}), "action": "rejected", "was_primary": from_is_primary},
            actor_role=actor_role,
            version_before=version_before,
            actor=actor,
        )
        _audit_interest(
            "rejected",
            locked,
            actor=actor,
            old={"interest_level": from_level, "is_primary": from_is_primary},
            new={"interest_level": locked.interest_level, "is_active": False},
            reason=cleaned_reason,
            severity="warning",
        )
    _notify(
        locked,
        actor=actor,
        event="crm_unit_interest.rejected",
        title="Объект аз рӯйхати таваҷҷуҳ бароварда шуд",
        body=cleaned_reason,
    )
    _broadcast(locked, events.UNIT_INTEREST_REJECTED)
    return locked, history


# --- E) барқарорсозӣ ---------------------------------------------------------
def restore_interest(
    *,
    interest: UnitInterest,
    actor=None,
    expected_version: int,
    reason: str = "",
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[UnitInterest, UnitInterestHistory]:
    """Таваҷҷуҳи радшударо бармегардонад.

    ``interest_level`` ба ``interested`` бармегардад — на ба дараҷаи пешинаи худ:
    баъди рад кардан «дараҷаи гарм»-и кӯҳна дигар далел надорад ва агент бояд
    онро бошуурона аз нав гузорад.

    ``is_primary`` БАРНАМЕГАРДАД: барқарорсозӣ набояд объекти асосии deal-ро
    хомӯшона иваз кунад — барои он амали ошкорои ``make-primary`` ҳаст.

    Агар дар ҳамон deal барои ҳамон объект аллакай таваҷҷуҳи ФАЪОЛ бошад,
    барқарорсозӣ бо ``duplicate_unit_interest`` рад мешавад — вагарна
    ``uq_unit_interest_opp_unit`` ҳамин ҷо ``IntegrityError`` медод.
    """
    with transaction.atomic():
        locked = lock_and_check(
            UnitInterest,
            pk=interest.pk,
            company=interest.company,
            expected_version=expected_version,
            entity_type=UNIT_INTEREST_ENTITY,
        )
        if locked.is_active:
            raise err.ValidationError(
                "Таваҷҷуҳ аллакай фаъол аст.",
                details={"reason": "already_active"},
            )
        assert_no_active_duplicate(
            locked.company,
            opportunity_id=locked.opportunity_id,
            unit_id=locked.unit_id,
            exclude_pk=locked.pk,
        )

        from_level = locked.interest_level
        version_before = locked.row_version

        locked.interest_level = UnitInterest.InterestLevel.INTERESTED
        locked.is_active = True
        locked.rejected_at = None
        locked.rejection_reason = ""
        locked.row_version += 1
        try:
            with transaction.atomic():
                locked.save(
                    update_fields=[
                        "interest_level",
                        "is_active",
                        "rejected_at",
                        "rejection_reason",
                        "row_version",
                        "updated_at",
                    ]
                )
        except IntegrityError as exc:
            raise _map_integrity_error(exc) from exc

        history = record_history(
            locked,
            from_level=from_level,
            to_level=locked.interest_level,
            from_is_primary=False,
            to_is_primary=False,
            reason=reason,
            source=source,
            metadata={**(metadata or {}), "action": "restored"},
            actor_role=actor_role,
            version_before=version_before,
            actor=actor,
        )
        _audit_interest(
            "restored",
            locked,
            actor=actor,
            old={"interest_level": from_level, "is_active": False},
            new={"interest_level": locked.interest_level, "is_active": True},
            reason=reason,
        )
    _notify(
        locked,
        actor=actor,
        event="crm_unit_interest.restored",
        title="Объект ба рӯйхати таваҷҷуҳ баргардонида шуд",
        body=reason,
    )
    _broadcast(locked, events.UNIT_INTEREST_RESTORED)
    return locked, history


# --- F) амалҳои иҷозатдодашуда -----------------------------------------------
def allowed_actions(interest: UnitInterest, *, has_permission: Callable[[str], bool]) -> dict:
    """Амалҳое, ки барои ин сатр ва ин корбар ҳоло имконпазиранд.

    Frontend бояд МАҲЗ ҳаминро истифода барад — рӯйхати қоидаҳо ҳеҷ гоҳ дар
    клиент такрор нашавад, вагарна ду нусхаи қоида пайдо мешаванд ва онҳо
    ҳатман аз ҳам мемонанд.
    """
    active = interest.is_active
    # (амал, шарти ҳолат, иҷозат, сабаб ҳатмист?)
    catalogue: list[tuple[str, bool, str, bool]] = [
        ("view", True, VIEW_PERMISSION, False),
        ("update", active, MANAGE_PERMISSION, False),
        (
            "make_primary",
            active and interest.opportunity_id is not None and not interest.is_primary,
            MANAGE_PERMISSION,
            False,
        ),
        ("reject", active, MANAGE_PERMISSION, True),
        ("restore", not active, MANAGE_PERMISSION, False),
    ]
    detailed = [
        {
            "action": action,
            "requires_reason": requires_reason,
            "required_permission": permission,
        }
        for action, available, permission, requires_reason in catalogue
        if available and has_permission(permission)
    ]
    return {
        "unit_interest_id": str(interest.pk),
        "interest_level": interest.interest_level,
        "is_primary": interest.is_primary,
        "is_active": active,
        "row_version": interest.row_version,
        "actions": [item["action"] for item in detailed],
        "allowed_actions": detailed,
    }
