"""Ledger-и ӯҳдадорӣ (Phase 7.4) — ягона ҷои навишти ``Commitment``.

*** ЧАРО ҲАМА ЧИЗ АЗ ``create_for_source`` МЕГУЗАРАД ***

Ӯҳдадорӣ аз чор манбаъ меояд (PO, шартнома, фармоиши тағйирот, дастӣ) ва ҳар
манбаъ дар app-и худ зиндагӣ мекунад. Агар ҳар кадоме сатри худро мустақим
менавишт, ҳисоби ДУКАРАТА кафолат мешуд: ``issue``-и такрории як PO, retry-и
шабака ё celery-и дубора корандохта ҳар бор сатри нав месохт ва «ӯҳдадории
лоиҳа» дар як рӯз ду баробар мешуд. Ин ҷо як дарвоза аст ва он ИДЕМПОТЕНТӢ
аст: манбаи такрорӣ ҳамон сатри аввалро бармегардонад, на хато.

*** ЧАРО ``sync_purchase_order_commitment`` ДАР МОЛИЯ АСТ, НА ДАР ТАЪМИНОТ ***

Қоидаи «PO-и тасдиқшуда ӯҳдадорӣ месозад» қоидаи МОЛИЯВӢ аст, на харидорӣ:
он ба буҷети лоиҳа, ба ҳисоби «boqимондаи буҷет» ва ба блоки аз буҷет зиёд
вобаста аст. Дар ``apps/procurement`` танҳо ДУ САТР мемонад (import + даъват),
то ҳангоми тағйири қоида як файл иваз шавад, на ду.

*** ЧАРО ДАР ҲАМОН ТРАНЗАКСИЯ, НА ``transaction.on_commit`` ***

``on_commit`` маънои он мебуд, ки байни commit-и PO ва сохтани ӯҳдадорӣ
тирезаи вақт ҳаст, ва агар worker/процесс маҳз дар ҳамон лаҳза биафтад, PO-и
issued бе ӯҳдадорӣ мемонд — яъне буҷет пули додашударо намедид. Даъвати
ҳамзамон ин ҳолатро номумкин мекунад: ё ҳарду ҳастанд, ё ҳеҷ кадом.
"""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import TYPE_CHECKING, Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils.money import to_money
from apps.common.versioning import lock_and_check

from .models_contract import LIVE_CONTRACT_STATUSES, Commitment, ProjectContract
from .services_costcodes import dominant_cost_code

if TYPE_CHECKING:  # pragma: no cover — танҳо барои type checker
    from apps.procurement.models_orders import PurchaseOrder

__all__ = [
    "ENTITY_TYPE",
    "adjust_amount",
    "cancel",
    "commitment_for_invoice",
    "covers_amount",
    "create_for_source",
    "find_covering_contract_commitment",
    "for_source",
    "purchase_order_cost_code",
    "release",
    "release_orders_covered_by_contract",
    "release_purchase_order_commitment",
    "restore",
    "sync_purchase_order_commitment",
]

#: Slug-и ягона барои audit.
ENTITY_TYPE = "finance_commitment"

_SOURCE = Commitment.SourceType
_STATUS = Commitment.Status

_ZERO = Decimal("0.00")


def _audit(
    action: str,
    commitment: Commitment,
    *,
    actor=None,
    membership=None,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    reason: str = "",
    severity: str = "notice",
    request=None,
) -> None:
    audit.record(
        f"{ENTITY_TYPE}.{action}",
        company=commitment.company,
        actor=actor,
        membership=membership,
        entity_type=ENTITY_TYPE,
        entity_id=commitment.pk,
        entity_label=str(commitment)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


def _status_for(current: Decimal, released: Decimal) -> str:
    """Ҳолат аз рақамҳо бармеояд, на баръакс — як формула, як ҳақиқат."""
    if released <= _ZERO:
        return _STATUS.ACTIVE
    if released >= current:
        return _STATUS.RELEASED
    return _STATUS.PARTIALLY_RELEASED


def for_source(company, *, source_type: str, source_id) -> Commitment | None:
    """Ӯҳдадории ин манбаъ (ё ``None``) — ягона роҳи ҷустуҷӯи манбаъ."""
    return (
        Commitment.objects.for_company(company)
        .filter(source_type=source_type, source_id=source_id)
        .first()
    )


def _locked(commitment: Commitment, *, expected_version: int | None) -> Commitment:
    """Сатрро қулф мекунад; бо ``expected_version`` version низ санҷида мешавад.

    Даъвати ДОХИЛӢ (аз PO/шартнома) version надорад — он ҷо ҳуҷҷати манбаъ
    аллакай зери қулфи худаш аст ва корбар ба ID-и ӯҳдадорӣ дастрасӣ надошт,
    то version-и онро донад. Даъвати API ҳамеша version мефиристад.
    """
    if expected_version is not None:
        return lock_and_check(
            Commitment,
            pk=commitment.pk,
            company=commitment.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
    locked = (
        Commitment.objects.for_company(commitment.company)
        .order_by()  # ниг. ``lock_and_check``: FOR UPDATE + JOIN-и ordering
        .select_for_update()
        .filter(pk=commitment.pk)
        .first()
    )
    if locked is None:  # pragma: no cover — сатр байни ду дархост нест шуд
        raise err.CommitmentInvalid("Ӯҳдадорӣ ёфт нашуд.")
    return locked


def create_for_source(
    company,
    *,
    project,
    source_type: str,
    source_id,
    amount: Decimal | int | str,
    currency: str = "TJS",
    cost_code=None,
    committed_at=None,
    actor=None,
    membership=None,
    request=None,
) -> Commitment:
    """Ӯҳдадориро барои манбаъ месозад — ИДЕМПОТЕНТӢ.

    Такрори ҳамон ``(source_type, source_id)`` ҳамон сатрро бармегардонад ва
    ХАТО НАМЕДИҲАД: даъваткунандагон (approve, issue, retry) набояд фарқи
    «бори аввал» ва «бори дуюм»-ро донанд. Хатои ``CommitmentDuplicate`` (409)
    танҳо ба API-и дастӣ тааллуқ дорад — ниг. ``create_manual``.
    """
    if source_type not in _SOURCE.values:
        raise err.CommitmentInvalid(
            "Навъи манбаи ӯҳдадорӣ номаълум аст.",
            details={"source_type": source_type, "allowed": list(_SOURCE.values)},
        )
    if project is None:
        raise err.CommitmentInvalid(
            "Ӯҳдадорӣ бе лоиҳа маъно надорад.",
            details={"reason": "project_required", "source_type": source_type},
        )
    if getattr(project, "company_id", None) != company.id:
        raise err.FinanceWrongTenant()
    if cost_code is not None and getattr(cost_code, "company_id", None) != company.id:
        raise err.FinanceWrongTenant()

    value = to_money(amount)
    if value < _ZERO:
        raise err.CommitmentInvalid(
            "Маблағи ӯҳдадорӣ манфӣ буда наметавонад.",
            details={"amount": str(value)},
        )

    existing = for_source(company, source_type=source_type, source_id=source_id)
    if existing is not None:
        return existing

    try:
        with transaction.atomic():
            commitment = Commitment.objects.create(
                company=company,
                project=project,
                cost_code=cost_code,
                source_type=source_type,
                source_id=source_id,
                original_amount=value,
                current_amount=value,
                released_amount=_ZERO,
                committed_at=committed_at or timezone.now(),
                status=_STATUS.ACTIVE,
                currency=currency,
                created_by=actor,
                updated_by=actor,
            )
    except IntegrityError:
        # Ду дархости ҳамзамон барои ҳамон манбаъ: constraint ғолибро
        # интихоб кард — мо сатри ӯро бармегардонем (идемпотентии воқеӣ).
        winner = for_source(company, source_type=source_type, source_id=source_id)
        if winner is None:  # pragma: no cover — race-и аз даст рафта
            raise err.CommitmentInvalid("Ӯҳдадорӣ сохта нашуд — такрор кунед.") from None
        return winner

    _audit(
        "created",
        commitment,
        actor=actor,
        membership=membership,
        new={
            "source_type": source_type,
            "source_id": str(source_id),
            "amount": str(value),
            "currency": currency,
        },
        request=request,
    )
    return commitment


def create_manual(
    company,
    *,
    project,
    amount: Decimal | int | str,
    currency: str = "TJS",
    cost_code=None,
    source_id=None,
    actor=None,
    membership=None,
    request=None,
) -> Commitment:
    """Ӯҳдадории ДАСТӢ — манбаи он худи сатр аст (UUID-и нав).

    Барои ӯҳдадорие, ки дар BuildHub ҳуҷҷати манбаъ надорад (масалан
    ваъдаи шифоҳии тасдиқшуда). Агар ``source_id``-и додашуда аллакай
    истифода шуда бошад — 409, на дубораистифода: сабти дастӣ бояд ошкоро
    бошад.
    """
    key = source_id or uuid.uuid4()
    if for_source(company, source_type=_SOURCE.MANUAL, source_id=key) is not None:
        raise err.CommitmentDuplicate(
            details={"source_type": _SOURCE.MANUAL, "source_id": str(key)}
        )
    return create_for_source(
        company,
        project=project,
        source_type=_SOURCE.MANUAL,
        source_id=key,
        amount=amount,
        currency=currency,
        cost_code=cost_code,
        actor=actor,
        membership=membership,
        request=request,
    )


def adjust_amount(
    commitment: Commitment,
    *,
    new_amount: Decimal | int | str,
    reason: str,
    expected_version: int | None = None,
    actor=None,
    membership=None,
    request=None,
) -> Commitment:
    """Маблағи ӯҳдадориро ислоҳ мекунад (amendment/revision-и манбаъ).

    【ЧАРО ISLOH, НА ТАҲРИРИ МАНБАЪ】 манбаъ (PO/шартнома) худаш таърихи
    тағйирро дар amendment/revision нигоҳ медорад; ӯҳдадорӣ инъикоси он аст.
    Маблағи нав аз ``released_amount`` паст шуда наметавонад — вагарна сатр
    ба ҳолати «бештар аз ваъда озод кардем» меафтод, ки маънои иқтисодӣ
    надорад ва ``ck_commitment_released_lte_current``-ро мешикаст.
    """
    if not reason.strip():
        raise err.ValidationError(
            "Барои ислоҳи ӯҳдадорӣ сабаб ҳатмист.", details={"field": "reason"}
        )
    value = to_money(new_amount)
    if value < _ZERO:
        raise err.CommitmentInvalid(
            "Маблағи ӯҳдадорӣ манфӣ буда наметавонад.", details={"amount": str(value)}
        )

    with transaction.atomic():
        locked = _locked(commitment, expected_version=expected_version)
        if locked.status == _STATUS.CANCELLED:
            raise err.CommitmentInvalid(
                "Ӯҳдадории бекоршуда ислоҳ намешавад.",
                details={"status": locked.status, "commitment_id": str(locked.pk)},
            )
        if value < locked.released_amount:
            raise err.CommitmentInvalid(
                "Маблағи нав аз маблағи аллакай озодшуда камтар аст.",
                details={"new_amount": str(value), "released": str(locked.released_amount)},
            )
        old = {"current_amount": str(locked.current_amount), "status": locked.status}
        locked.current_amount = value
        locked.status = _status_for(value, locked.released_amount)
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["current_amount", "status", "updated_by", "row_version", "updated_at"]
        )

    _audit(
        "adjusted",
        locked,
        actor=actor,
        membership=membership,
        old=old,
        new={"current_amount": str(value), "status": locked.status},
        reason=reason,
        request=request,
    )
    return locked


def release(
    commitment: Commitment,
    amount: Decimal | int | str,
    reason: str = "",
    *,
    expected_version: int | None = None,
    actor=None,
    membership=None,
    request=None,
) -> Commitment:
    """Қисми ӯҳдадориро озод мекунад (ҳисобнома омад, PO баста шуд…).

    Озодкунӣ ҳеҷ гоҳ аз ӯҳдадории КУШОДА зиёд буда наметавонад: вагарна
    ҳисоботи буҷет «ӯҳдадории манфӣ» нишон медод ва пули аз ҳисоб рафта дубора
    ҳамчун захира пайдо мешуд.
    """
    value = to_money(amount)
    if value <= _ZERO:
        raise err.CommitmentInvalid(
            "Маблағи озодкунӣ бояд аз сифр зиёд бошад.", details={"amount": str(value)}
        )

    with transaction.atomic():
        locked = _locked(commitment, expected_version=expected_version)
        if locked.status == _STATUS.CANCELLED:
            raise err.CommitmentInvalid(
                "Ӯҳдадории бекоршуда озод намешавад.",
                details={"status": locked.status, "commitment_id": str(locked.pk)},
            )
        open_amount = locked.current_amount - locked.released_amount
        if value > open_amount:
            raise err.CommitmentInvalid(
                "Маблағи озодкунӣ аз ӯҳдадории кушода зиёд аст.",
                details={"amount": str(value), "open_amount": str(open_amount)},
            )
        old = {"released_amount": str(locked.released_amount), "status": locked.status}
        locked.released_amount = locked.released_amount + value
        locked.status = _status_for(locked.current_amount, locked.released_amount)
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["released_amount", "status", "updated_by", "row_version", "updated_at"]
        )

    _audit(
        "released",
        locked,
        actor=actor,
        membership=membership,
        old=old,
        new={"released_amount": str(locked.released_amount), "status": locked.status},
        reason=reason,
        request=request,
    )
    return locked


def restore(
    commitment: Commitment,
    amount: Decimal | int | str,
    reason: str,
    *,
    expected_version: int | None = None,
    actor=None,
    membership=None,
    request=None,
) -> Commitment:
    """Озодкунии қаблиро БАРМЕГАРДОНАД — ҷуфти ҳатмии ``release``.

    *** ЧАРО ИН ФУНКСИЯ ЛОЗИМ АСТ ***

    Ҳисобномаи тасдиқшуда ӯҳдадориро мисраф мекунад
    (``services_invoice.approve_invoice``). Агар ҳамон ҳисобнома сторно шавад,
    ваъда БОЗ кушода мешавад: мол ҳанӯз лозим аст ва пули он бояд дар буҷет
    захира бимонад. Бе баргардонидан бекоркунии ҳисобнома пулро аз буҷет
    БЕРУН мебаровард — ӯҳдадорӣ пӯшида мемонд, ҳисобнома нест шуд, ва лоиҳа
    маблағи ваъдашударо дигар ҳеҷ ҷо намедид.

    *** ЧАРО ``adjust_amount`` МУВОФИҚ НЕСТ ***

    ``adjust_amount`` ``current_amount``-ро иваз мекунад, яъне «ваъда худаш
    дигар шуд» мегӯяд. Ин ҷо ваъда ҳамон аст — танҳо мисрафи он бекор мешавад.
    Ду ҳодисаи гуногун бояд ду сатри гуногуни аудит диҳанд.

    Идемпотентӣ дар даъваткунанда аст (``VendorInvoice.commitment_released_amount``):
    ин ҷо танҳо аз ``released_amount``-и ҷорӣ зиёд буда наметавонад — вагарна
    сатр ба ``released < 0`` меафтод ва ``ck_commitment_amounts_gte0``
    мешикаст.
    """
    value = to_money(amount)
    if value <= _ZERO:
        raise err.CommitmentInvalid(
            "Маблағи баргардонидан бояд аз сифр зиёд бошад.", details={"amount": str(value)}
        )

    with transaction.atomic():
        locked = _locked(commitment, expected_version=expected_version)
        if locked.status == _STATUS.CANCELLED:
            raise err.CommitmentInvalid(
                "Ӯҳдадории бекоршуда барқарор намешавад.",
                details={"status": locked.status, "commitment_id": str(locked.pk)},
            )
        if value > locked.released_amount:
            raise err.CommitmentInvalid(
                "Маблағи баргардонидан аз маблағи озодшуда зиёд аст.",
                details={"amount": str(value), "released": str(locked.released_amount)},
            )
        old = {"released_amount": str(locked.released_amount), "status": locked.status}
        locked.released_amount = locked.released_amount - value
        locked.status = _status_for(locked.current_amount, locked.released_amount)
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["released_amount", "status", "updated_by", "row_version", "updated_at"]
        )

    _audit(
        "restored",
        locked,
        actor=actor,
        membership=membership,
        old=old,
        new={"released_amount": str(locked.released_amount), "status": locked.status},
        reason=reason,
        severity="warning",
        request=request,
    )
    return locked


def release_remaining(
    commitment: Commitment,
    *,
    reason: str,
    expected_version: int | None = None,
    actor=None,
    membership=None,
    request=None,
) -> Commitment:
    """Тамоми ӯҳдадории кушодаро озод мекунад; агар кушода набошад — no-op.

    Идемпотентӣ қасдан: бекоркунии такрории манбаъ набояд 422 диҳад.
    """
    fresh = Commitment.objects.for_company(commitment.company).filter(pk=commitment.pk).first()
    if fresh is None:  # pragma: no cover — сатр нест шуд
        return commitment
    open_amount = fresh.current_amount - fresh.released_amount
    if fresh.status == _STATUS.CANCELLED or open_amount <= _ZERO:
        return fresh
    return release(
        fresh,
        open_amount,
        reason,
        expected_version=expected_version,
        actor=actor,
        membership=membership,
        request=request,
    )


def cancel(
    commitment: Commitment,
    *,
    reason: str,
    expected_version: int | None = None,
    actor=None,
    membership=None,
    request=None,
) -> Commitment:
    """Ӯҳдадориро бекор мекунад — манбаъ умуман амалӣ нашуд.

    Фарқ аз ``release``: озодкунӣ маънои «ваъда иҷро шуд ва ба хароҷот
    гузашт» дорад, бекоркунӣ — «ваъда умуман набуд». Ҳарду ӯҳдадории кушодаро
    сифр мекунанд, вале дар ҳисобот ду сатри гуногунанд.
    """
    if not reason.strip():
        raise err.ValidationError(
            "Барои бекор кардани ӯҳдадорӣ сабаб ҳатмист.", details={"field": "reason"}
        )
    with transaction.atomic():
        locked = _locked(commitment, expected_version=expected_version)
        if locked.status == _STATUS.CANCELLED:
            return locked  # идемпотентӣ
        old = {"status": locked.status}
        locked.status = _STATUS.CANCELLED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

    _audit(
        "cancelled",
        locked,
        actor=actor,
        membership=membership,
        old=old,
        new={"status": _STATUS.CANCELLED},
        reason=reason,
        severity="warning",
        request=request,
    )
    return locked


# =============================================================================
# Ҳамгироӣ бо Phase 6 — фармоиши харид
# =============================================================================
def find_covering_contract_commitment(order: PurchaseOrder) -> Commitment | None:
    """Ӯҳдадории шартномае, ки ин PO-ро аллакай ПӮШОНИДААСТ (ё ``None``).

    *** ЧАРО ИН САНҶИШ ҲАСТ — ҲИСОБИ ДУКАРАТА ***

    Вақте лоиҳа бо таъминкунанда шартномаи молиявӣ дорад ва он тасдиқ шудааст,
    маблағи пурраи шартнома АЛЛАКАЙ ҳамчун ӯҳдадории лоиҳа сабт шудааст. PO-и
    минбаъда танҳо як «кашидан» аз ҳамон шартнома аст, на ваъдаи НАВ. Агар мо
    барои он ӯҳдадории дуюм месохтем, буҷети лоиҳа ҳамон пулро ДУ БОР захира
    мекард ва «боқимондаи буҷет» бардурӯғ манфӣ мешуд.

    Мувофиқат аз рӯи (лоиҳа + таъминкунанда) меравад: PO-и Phase 6 ба
    ``ProjectContract`` FK надорад ва илова кардани он тағйири модели таъминот
    мебуд, ки доираи ин мавҷ нест. Шартнома бояд ЗИНДА бошад
    (``LIVE_CONTRACT_STATUSES``) ва ӯҳдадории худаш дошта бошад — вагарна ҳеҷ
    чиз пӯшонида нашудааст.

    *** ЧАРО МАБЛАҒ ҲАМ БА НАЗАР ГИРИФТА МЕШАВАД ***

    То ин ислоҳ ин ҷо ``.first()``-и бе ҳеҷ муқоиса буд: ҳар шартномаи зинда
    ҲАР PO-ро «пӯшонида» мешумурд. Шартномаи 1 000 сомонӣ PO-и 500 000-ро
    хомӯш мекард ва буҷет ним миллион ваъдаи додашударо УМУМАН намедид — хатои
    баръакси ҳисоби дукарата ва хатарноктар аз он. Пӯшонида ҳисоб мешавад
    танҳо он ӯҳдадории шартнома, ки ӯҳдадории КУШОДАи он (``current −
    released``) аз маблағи PO кам нест ва асъораш ҳамон аст. Вагарна PO
    ваъдаи ИЛОВАГӢ аст ва ӯҳдадории худро мегирад.
    """
    project_id = getattr(order, "project_id", None)
    supplier_id = getattr(order, "supplier_id", None)
    if project_id is None or supplier_id is None:
        return None
    contract_ids = list(
        ProjectContract.objects.for_company_id(order.company_id)
        .filter(
            project_id=project_id,
            counterparty_supplier_id=supplier_id,
            status__in=LIVE_CONTRACT_STATUSES,
        )
        .values_list("pk", flat=True)
    )
    if not contract_ids:
        return None
    amount = to_money(getattr(order, "total_amount", _ZERO) or _ZERO)
    currency = getattr(order, "currency", None) or "TJS"
    candidates = (
        Commitment.objects.for_company_id(order.company_id)
        .filter(source_type=_SOURCE.CONTRACT, source_id__in=contract_ids)
        .exclude(status=_STATUS.CANCELLED)
        .order_by("-current_amount", "pk")
    )
    for commitment in candidates:
        if covers_amount(commitment, amount=amount, currency=currency):
            return commitment
    return None


def covers_amount(commitment: Commitment, *, amount: Decimal, currency: str) -> bool:
    """Оё ин ӯҳдадорӣ маблағи додашударо ПУРРА мепӯшонад.

    Ду шарт: асъор ҳамон аст (муқоисаи 500 USD бо 500 TJS маъно надорад) ва
    ӯҳдадории КУШОДА (``current − released``) аз маблағ кам нест.
    """
    if commitment.currency != currency:
        return False
    open_amount = to_money(commitment.current_amount) - to_money(commitment.released_amount)
    return open_amount >= to_money(amount)


def purchase_order_cost_code(order: PurchaseOrder):
    """Коди хароҷоти PO — аз САТРҲОи он, бо қоидаи ягонаи ҳукмронӣ.

    *** ЧАРО САТР МАНБАИ ҲАҚИҚАТ АСТ ***

    Коди хароҷот дар сатри фармоиш зиндагӣ мекунад: маҳз он ҷо корбар медонад,
    ки семент ба «Масолеҳ» меравад ва иҷораи кран ба «Техника». Сарлавҳа ин
    маълумотро надорад ва ҳар кӯшиши тахмин хароҷотро ба коди тасодуфӣ мебурд.

    *** ЧАРО ЯК КОД, НА ҲАМАИ КОДҲО ***

    ``Commitment`` барои як манбаъ МАҲЗ ЯК сатр дорад
    (``uq_commitment_company_source``) — маҳз ин ҳисоби дукаратаро мебандад.
    Пас snapshot низ як код аст. Тақсими нозук кори ``CostAllocation``-и
    хароҷоти воқеист, на кори ledger-и ваъда.

    Вазн ``line_total`` аст (server-ҳисоб, аллакай бе тахфиф): «ин фармоиш
    асосан чӣ буд». Қоида дар ``services_costcodes.dominant_cost_code`` — ҳамон
    нусхае, ки коди сатри ``actual``-и ҳисобномаро интихоб мекунад.
    """
    return dominant_cost_code(
        (line.cost_code, line.line_total) for line in order.lines.select_related("cost_code").all()
    )


def sync_purchase_order_commitment(
    order: PurchaseOrder,
    *,
    actor=None,
    membership=None,
    request=None,
) -> Commitment | None:
    """PO-и тасдиқшуда/содиршударо бо ledger-и ӯҳдадорӣ ҳамоҳанг мекунад.

    Ин ЯГОНА нуқтаи вуруд аз ``apps/procurement`` аст (approve/issue/amend).
    Рафтор:

    - PO-и бе лоиҳа ӯҳдадорӣ намесозад: ӯҳдадорӣ ҳамеша ба буҷети ЛОИҲА зада
      мешавад, ва хариди хоҷагии умумӣ лоиҳа надорад.
    - Агар шартномаи зинда ин PO-ро пӯшонад — ӯҳдадории НАВ сохта намешавад
      (ниг. ``find_covering_contract_commitment``).
    - Сатри мавҷуда бо ``total_amount``-и ҷорӣ ҳамоҳанг карда мешавад
      (amendment маблағро иваз мекунад) — ҳамеша ``adjust``, ҳеҷ гоҳ сатри нав.

    *** КОДИ ХАРОҶОТ SNAPSHOT АСТ, НА ПАЙВАНДИ ЗИНДА ***

    Код МАҲЗ ҲАНГОМИ СОХТАНИ сатр аз сатрҳои PO гирифта мешавад ва баъд аз он
    ҳеҷ гоҳ аз нав хонда НАМЕШАВАД. Тағйири баъдии коди сатр (ё amendment)
    ӯҳдадории аллакай сохташударо ТАҒЙИР НАМЕДИҲАД. Сабаб: ба ин сатр аллакай
    accrual-ҳои GRN ва хароҷоти воқеӣ часпидаанд ва онҳо дар ledger-и
    тағйирнопазир бо КОДИ КӮҲНА хобидаанд. Агар snapshot «зинда» мешуд, як
    таҳрири сатри PO ҳисоботи молҳои аллакай қабулшударо бе ҳеҷ ҳуҷҷат ба коди
    дигар мекӯчонд — маҳз ҳамон дарси ``CostTransfer``: ислоҳ танҳо бо ҳуҷҷати
    ошкоро меравад.
    """
    project = getattr(order, "project", None)
    if project is None:
        return None

    existing = for_source(order.company, source_type=_SOURCE.PURCHASE_ORDER, source_id=order.pk)
    if existing is None:
        if find_covering_contract_commitment(order) is not None:
            return None
        return create_for_source(
            order.company,
            project=project,
            source_type=_SOURCE.PURCHASE_ORDER,
            source_id=order.pk,
            amount=order.total_amount,
            currency=order.currency,
            cost_code=purchase_order_cost_code(order),
            actor=actor,
            membership=membership,
            request=request,
        )

    if to_money(order.total_amount) == existing.current_amount:
        return existing
    return adjust_amount(
        existing,
        new_amount=order.total_amount,
        reason=f"purchase_order:{order.number}",
        actor=actor,
        membership=membership,
        request=request,
    )


def release_orders_covered_by_contract(
    contract: ProjectContract,
    *,
    actor=None,
    membership=None,
    request=None,
) -> list[Commitment]:
    """Ӯҳдадории PO-ҳоеро озод мекунад, ки шартномаи тасдиқшуда онҳоро мепӯшонад.

    *** ЧАРО ИН ФУНКСИЯ ВУҶУД ДОРАД — САМТИ ДУЮМИ ҲИСОБИ ДУКАРАТА ***

    ``find_covering_contract_commitment`` танҳо ЯК самтро мебандад: «шартнома
    аллакай ҳаст -> PO-и нав ӯҳдадорӣ намесозад». Самти МУҚОБИЛ кушода буд:
    агар PO-ҳо ПЕШ аз шартнома тасдиқ шуда бошанд (амалияи муқаррарӣ — аввал
    харид мешавад, баъд шартномаи чорчӯба расмӣ мешавад), тасдиқи шартнома
    ӯҳдадории ДУЮМро болои ҳамон пул месохт. Дар маълумоти зинда ин чунин
    менамуд: ӯҳдадории кушодаи лоиҳа 588 000 -> 705 600 сомонӣ, яъне +117 600
    — маҳз маблағи PO-е, ки аллакай ҳисоб шуда буд.

    *** ЧАРО ``release``, НА ``cancel`` ***

    PO-и худаш бекор нашудааст: ваъда воқеӣ буд ва акнун онро шартнома дар
    бар мегирад. ``release`` сатрро бо таърихаш нигоҳ медорад ва «чӣ қадар
    ваъда дода будем» дар ҳисобот дида мешавад; ``cancel`` онро аз ҳисобот
    мебурд.

    *** ЧАРО ТО ҲАДДИ МАБЛАҒИ ШАРТНОМА ***

    Шартнома танҳо он қадарро пӯшонида метавонад, ки худаш арзиш дорад.
    PO-ҳои аз он зиёд ваъдаи ИЛОВАГӢ мемонанд ва ӯҳдадории худро нигоҳ
    медоранд — вагарна шартномаи 1 000 сомонӣ PO-и 500 000-ро хомӯш мекард.
    Тартиб детерминистӣ аст (аз хурдтарин ӯҳдадорӣ сар мешавад), то ду
    даъвати ҳамон шартнома ҳамон натиҷаро диҳад.
    """
    from apps.procurement.models_orders import PurchaseOrder

    supplier_id = contract.counterparty_supplier_id
    if supplier_id is None:
        # Шартномаи бо тарафи бе феҳрист (``counterparty_name``) ба PO пайванд
        # надорад: PO ҳамеша ба ``Supplier``-и феҳрист баста мешавад.
        return []

    order_ids = list(
        PurchaseOrder.objects.for_company_id(contract.company_id)
        .filter(project_id=contract.project_id, supplier_id=supplier_id)
        .values_list("pk", flat=True)
    )
    if not order_ids:
        return []

    budget = to_money(contract.current_value)
    released: list[Commitment] = []
    rows = (
        Commitment.objects.for_company_id(contract.company_id)
        .filter(
            source_type=_SOURCE.PURCHASE_ORDER,
            source_id__in=order_ids,
            currency=contract.currency,
        )
        .exclude(status__in=[_STATUS.CANCELLED, _STATUS.RELEASED])
        .order_by("current_amount", "pk")
    )
    for commitment in rows:
        open_amount = to_money(commitment.current_amount) - to_money(commitment.released_amount)
        if open_amount <= _ZERO or open_amount > budget:
            continue
        released.append(
            release(
                commitment,
                open_amount,
                f"covered_by_contract:{contract.number}",
                actor=actor,
                membership=membership,
                request=request,
            )
        )
        budget -= open_amount
    return released


def release_purchase_order_commitment(
    order: PurchaseOrder,
    *,
    reason: str,
    actor=None,
    membership=None,
    request=None,
) -> Commitment | None:
    """Бекоркунии PO -> озодкунии ПУРРАи ӯҳдадории он.

    ``release`` интихоб шуд, на ``cancel``: барои ҳисоботи буҷет муҳим аст, ки
    сатр бо таърихи худ монад ва «чӣ қадар ваъда дода будем» дидашаванда
    бошад; бекоркунии сатр ин рақамро аз ҳисобот мебурд.
    """
    commitment = for_source(order.company, source_type=_SOURCE.PURCHASE_ORDER, source_id=order.pk)
    if commitment is None:
        return None
    return release_remaining(
        commitment,
        reason=reason or f"purchase_order_cancelled:{order.number}",
        actor=actor,
        membership=membership,
        request=request,
    )


# =============================================================================
# Ҳамгироӣ бо Phase 7.5 — ҳисобнома ӯҳдадориро МИСРАФ мекунад
# =============================================================================
def commitment_for_invoice(invoice) -> Commitment | None:
    """Ӯҳдадорие, ки ин ҳисобнома аз он «мекашад» (ё ``None``).

    *** ЧАРО ИН ҶУСТУҶӮ ЛОЗИМ АСТ — ҲИСОБИ ДУКАРАТА ***

    То ин ислоҳ ``release_purchase_order_commitment`` ТАНҲО аз ``cancel_order``
    даъват мешуд. Яъне PO-и пурра ҳисобномашуда ва пардохтшуда ӯҳдадории худро
    АБАДӢ кушода нигоҳ медошт ва ``committed_open + actual`` ҳамон як пулро ДУ
    БОР мешумурд: як бор ҳамчун «ваъда додаем», бори дуюм ҳамчун «харҷ кардем».
    Ваъда ҳангоми posting-и ``actual`` мисраф мешавад, на ҳангоми бекоркунии PO.

    *** ЧАРО ДУ РОҲ ***

    1. ``invoice.purchase_order`` — роҳи МУҚАРРАРӢ: ``VendorInvoice`` ба PO FK-и
       мустақим дорад, пас ҳеҷ тахмин лозим нест.
    2. ``invoice.contract`` — PO метавонад ӯҳдадории худро НАДОШТА бошад, зеро
       шартномаи зинда онро мепӯшонад (``find_covering_contract_commitment``).
       Он гоҳ пул дар ӯҳдадории ШАРТНОМА захира шудааст ва маҳз онро мисраф
       кардан лозим — вагарна ҳисобномаи зерпудрат ҳеҷ гоҳ ваъдаро намекушод.

    Ҳисобномаи бе ҳарду пайванд (харидории мустақим бе ҳуҷҷати ваъда) ``None``
    мегирад: ӯҳдадорие нест, ки мисраф шавад, ва ин ҳолати муқаррарист.
    """
    company = invoice.company
    order_id = getattr(invoice, "purchase_order_id", None)
    if order_id is not None:
        found = for_source(company, source_type=_SOURCE.PURCHASE_ORDER, source_id=order_id)
        if found is not None:
            return found
        # PO ӯҳдадории худро надорад — эҳтимол шартнома онро мепӯшонад.
        order = getattr(invoice, "purchase_order", None)
        if order is not None:
            covering = find_covering_contract_commitment(order)
            if covering is not None:
                return covering

    contract_id = getattr(invoice, "contract_id", None)
    if contract_id is not None:
        return for_source(company, source_type=_SOURCE.CONTRACT, source_id=contract_id)
    return None
